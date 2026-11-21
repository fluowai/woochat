import {
  sendInteractiveButtons,
  sendInteractiveList,
  sendMediaMessage,
  sendTextMessage,
  type InteractiveButton,
  type InteractiveListSection,
  type MediaKind,
} from '@/lib/whatsapp/meta-api'
import type { InteractiveMessagePayload } from '@/lib/whatsapp/interactive'
import { decrypt } from '@/lib/whatsapp/encryption'
import {
  phoneVariants,
  isRecipientNotAllowedError,
} from '@/lib/whatsapp/phone-utils'
import { resolveContactSendTarget } from '@/lib/whatsapp/wa-identity'
import { assertConversationInAccount } from '@/lib/whatsapp/conversation-scope'
import { wahaProvider } from '@/lib/whatsapp/providers/waha-provider'
import { supabaseAdmin } from './admin-client'
import { synthesizeSpeech } from '@/lib/voice/voicebox-client'
import { getT } from '@/lib/i18n/translate'

const t = getT('LibErrors')

// ------------------------------------------------------------
// Flows-side Multi-Provider WhatsApp Sender (Meta Cloud API + WAHA).
//
// Supports official WhatsApp Business Cloud API and non-official
// WhatsApp connectors (WAHA / direct connection). Resolves the active
// channel or fallback config and dispatches text, media, buttons,
// and lists with formatting fallbacks where appropriate.
// ------------------------------------------------------------

export type ResolvedConnection =
  | { provider: 'meta'; phoneNumberId: string; accessToken: string }
  | { provider: 'waha'; sessionName: string }

export async function resolveAccountWhatsAppConnection(
  db: ReturnType<typeof supabaseAdmin>,
  accountId: string,
  conversationId?: string,
): Promise<ResolvedConnection> {
  // 1. If conversation has explicit channel_id, check whatsapp_channels
  if (conversationId) {
    const { data: conv } = await db
      .from('conversations')
      .select('channel_id')
      .eq('id', conversationId)
      .eq('account_id', accountId)
      .maybeSingle()

    if (conv?.channel_id) {
      const { data: channel } = await db
        .from('whatsapp_channels')
        .select('*')
        .eq('id', conv.channel_id)
        .eq('account_id', accountId)
        .maybeSingle()

      if (channel) {
        if (channel.provider === 'waha') {
          return {
            provider: 'waha',
            sessionName: channel.phone_number_id || 'default',
          }
        }
        let token = channel.access_token || ''
        try {
          token = decrypt(token)
        } catch {
          // raw
        }
        return {
          provider: 'meta',
          phoneNumberId: channel.phone_number_id,
          accessToken: token,
        }
      }
    }
  }

  // 2. Active whatsapp_config row (Meta)
  const { data: wcConfig } = await db
    .from('whatsapp_config')
    .select('phone_number_id, access_token, status')
    .eq('account_id', accountId)
    .maybeSingle()

  if (wcConfig && wcConfig.status !== 'disconnected' && wcConfig.access_token) {
    let token = ''
    try {
      token = decrypt(wcConfig.access_token)
    } catch {
      token = wcConfig.access_token
    }
    return {
      provider: 'meta',
      phoneNumberId: wcConfig.phone_number_id,
      accessToken: token,
    }
  }

  // 3. Connected whatsapp_channels row
  const { data: channels } = await db
    .from('whatsapp_channels')
    .select('*')
    .eq('account_id', accountId)
    .eq('connection_state', 'connected')
    .limit(1)

  const activeChannel = channels?.[0]
  if (activeChannel) {
    if (activeChannel.provider === 'waha') {
      return {
        provider: 'waha',
        sessionName: activeChannel.phone_number_id || 'default',
      }
    }
    let token = activeChannel.access_token || ''
    try {
      token = decrypt(token)
    } catch {
      // raw
    }
    return {
      provider: 'meta',
      phoneNumberId: activeChannel.phone_number_id,
      accessToken: token,
    }
  }

  // 4. Any WAHA channel as fallback
  const { data: wahaChannels } = await db
    .from('whatsapp_channels')
    .select('*')
    .eq('account_id', accountId)
    .eq('provider', 'waha')
    .limit(1)

  if (wahaChannels?.[0]) {
    return {
      provider: 'waha',
      sessionName: wahaChannels[0].phone_number_id || 'default',
    }
  }

  // If whatsapp_config exists even if status is not 'connected' (fallback for existing configs/tests)
  if (wcConfig?.phone_number_id) {
    let token = ''
    try {
      token = decrypt(wcConfig.access_token)
    } catch {
      token = wcConfig.access_token || ''
    }
    return {
      provider: 'meta',
      phoneNumberId: wcConfig.phone_number_id,
      accessToken: token,
    }
  }

  throw new Error(t('send.notConfigured'))
}

/**
 * Resolve the account's Meta sending credentials: the phone number id
 * plus the DECRYPTED access token from `whatsapp_config`. The single
 * home for that decrypt step — callers outside this file (the AI
 * auto-reply's typing indicator) reuse it rather than growing a copy.
 */
export async function loadAccountMetaCredentials(
  db: ReturnType<typeof supabaseAdmin>,
  accountId: string,
): Promise<{ phoneNumberId: string; accessToken: string }> {
  const { data: config, error: configErr } = await db
    .from('whatsapp_config')
    .select('phone_number_id, access_token')
    .eq('account_id', accountId)
    .single()
  if (configErr || !config) {
    throw new Error(t('send.notConfigured'))
  }
  return {
    phoneNumberId: config.phone_number_id,
    accessToken: decrypt(config.access_token),
  }
}

interface SendTextEngineArgs {
  /** Account-level tenancy key. Drives contact + whatsapp_config
   *  lookups so a flow authored by user A still sends through the
   *  WhatsApp number user B saved on the same account. */
  accountId: string
  /** Original author of the flow — used for INSERT audit columns
   *  and for resolving the agent's identity in logs. Not consulted
   *  for tenancy. */
  userId: string
  conversationId: string
  contactId: string
  text: string
  /** Marks the persisted message row `ai_generated = true` so the inbox
   *  badges it as an AI reply. Only the auto-reply bot sets this;
   *  deterministic Flow/automation sends leave it false. */
  aiGenerated?: boolean
}

/**
 * Send a plain-text WhatsApp message from the Flows engine.
 *
 * Used by the runner's `send_message` and `collect_input` nodes —
 * both prompt the customer with text and either auto-advance (the
 * send_message case) or suspend awaiting a text reply (collect_input).
 *
 * Wraps the same phone-variant retry + DB persistence pattern as the
 * interactive senders; the duplication will be DRY'd into a shared
 * `engineSendBase` once the v2 features (templates with variables,
 * media sends) settle.
 */
export async function engineSendText(
  args: SendTextEngineArgs,
): Promise<{ whatsapp_message_id: string }> {
  const db = supabaseAdmin()

  const { data: contact, error: contactErr } = await db
    .from('contacts')
    .select('id, phone, wa_user_id')
    .eq('id', args.contactId)
    .eq('account_id', args.accountId)
    .maybeSingle()
  if (contactErr || !contact) {
    throw new Error(t('send.contactNotFound'))
  }

  // Same for the conversation the message lands in — see
  // conversation-scope.ts (GHSA-m4fx-g6pr-hrw8).
  await assertConversationInAccount(db, args.conversationId, args.accountId)

  // Phone number, or the business-scoped user ID when Meta has never
  // given us a number for this customer (issue #519).
  const sendTarget = resolveContactSendTarget(contact)
  if (!sendTarget) {
    throw new Error(
      t('send.noWhatsAppAddress', { phone: contact.phone || t('send.none') })
    )
  }
  const sanitized = sendTarget.target

  const conn = await resolveAccountWhatsAppConnection(
    db,
    args.accountId,
    args.conversationId,
  )

  let waMessageId = ''

  if (conn.provider === 'waha') {
    const res = await wahaProvider.sendText({
      phoneNumberId: conn.sessionName,
      accessToken: '',
      to: sanitized,
      text: args.text,
    })
    waMessageId = res.messageId
  } else {
    const attempt = async (phone: string): Promise<string> => {
      const r = await sendTextMessage({
        phoneNumberId: conn.phoneNumberId,
        accessToken: conn.accessToken,
        to: phone,
        text: args.text,
      })
      return r.messageId
    }

    const variants = sendTarget.isPhone ? phoneVariants(sanitized) : [sanitized]
    let workingPhone = sanitized
    let lastError: unknown = null
    for (const v of variants) {
      try {
        waMessageId = await attempt(v)
        workingPhone = v
        lastError = null
        break
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (!isRecipientNotAllowedError(msg)) throw err
        lastError = err
      }
    }
    if (lastError) throw lastError

    if (sendTarget.isPhone && workingPhone !== sanitized) {
      await db.from('contacts').update({ phone: workingPhone }).eq('id', contact.id)
    }
  }

  const { error: msgErr } = await db.from('messages').insert({
    conversation_id: args.conversationId,
    sender_type: 'bot',
    content_type: 'text',
    content_text: args.text,
    message_id: waMessageId,
    status: 'sent',
    ai_generated: args.aiGenerated ?? false,
  })
  if (msgErr) {
    throw new Error(t('send.dbInsertFailed', { message: msgErr.message }))
  }

  await db
    .from('conversations')
    .update({
      last_message_text: args.text,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', args.conversationId)
    .eq('account_id', args.accountId)

  return { whatsapp_message_id: waMessageId }
}

interface SendMediaEngineArgs {
  accountId: string
  userId: string
  conversationId: string
  contactId: string
  kind: MediaKind
  /** Public URL Meta fetches at send time. */
  link: string
  caption?: string
  /** Document-only; ignored by Meta for image/video. */
  filename?: string
  aiGenerated?: boolean
}

/**
 * Send an image / video / document from the Flows engine.
 *
 * Used by the runner's `send_media` node. Auto-advances after the
 * send lands (same suspend semantics as send_message). Same
 * phone-variant retry + DB persistence as the text/interactive
 * senders; persists the outgoing message with `content_type` matching
 * the media kind so the inbox renders the right preview.
 */
export async function engineSendMedia(
  args: SendMediaEngineArgs,
): Promise<{ whatsapp_message_id: string }> {
  const db = supabaseAdmin()

  const { data: contact, error: contactErr } = await db
    .from('contacts')
    .select('id, phone, wa_user_id')
    .eq('id', args.contactId)
    .eq('account_id', args.accountId)
    .maybeSingle()
  if (contactErr || !contact) {
    throw new Error(t('send.contactNotFound'))
  }

  // Same for the conversation the message lands in — see
  // conversation-scope.ts (GHSA-m4fx-g6pr-hrw8).
  await assertConversationInAccount(db, args.conversationId, args.accountId)

  // Phone number, or the business-scoped user ID when Meta has never
  // given us a number for this customer (issue #519).
  const sendTarget = resolveContactSendTarget(contact)
  if (!sendTarget) {
    throw new Error(
      t('send.noWhatsAppAddress', { phone: contact.phone || t('send.none') })
    )
  }
  const sanitized = sendTarget.target

  const conn = await resolveAccountWhatsAppConnection(
    db,
    args.accountId,
    args.conversationId,
  )

  let waMessageId = ''

  if (conn.provider === 'waha') {
    const res = await wahaProvider.sendMedia({
      phoneNumberId: conn.sessionName,
      accessToken: '',
      to: sanitized,
      kind: args.kind,
      link: args.link,
      caption: args.caption,
      filename: args.filename,
    })
    waMessageId = res.messageId
  } else {
    const attempt = async (phone: string): Promise<string> => {
      const r = await sendMediaMessage({
        phoneNumberId: conn.phoneNumberId,
        accessToken: conn.accessToken,
        to: phone,
        kind: args.kind,
        link: args.link,
        caption: args.caption,
        filename: args.filename,
      })
      return r.messageId
    }

    const variants = sendTarget.isPhone ? phoneVariants(sanitized) : [sanitized]
    let workingPhone = sanitized
    let lastError: unknown = null
    for (const v of variants) {
      try {
        waMessageId = await attempt(v)
        workingPhone = v
        lastError = null
        break
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (!isRecipientNotAllowedError(msg)) throw err
        lastError = err
      }
    }
    if (lastError) throw lastError

    if (sendTarget.isPhone && workingPhone !== sanitized) {
      await db.from('contacts').update({ phone: workingPhone }).eq('id', contact.id)
    }
  }

  // content_type='image'|'video'|'document' — these are already in the
  // messages_content_type_check constraint (migration 001 + 010).
  // content_text carries the caption (or empty) so the conversation
  // list preview shows something meaningful when the user glances at it.
  const preview = args.caption?.trim() || `[${args.kind}]`
  const { error: msgErr } = await db.from('messages').insert({
    conversation_id: args.conversationId,
    sender_type: 'bot',
    content_type: args.kind,
    content_text: args.caption ?? null,
    message_id: waMessageId,
    status: 'sent',
    ai_generated: args.aiGenerated ?? false,
  })
  if (msgErr) {
    throw new Error(t('send.dbInsertFailed', { message: msgErr.message }))
  }

  await db
    .from('conversations')
    .update({
      last_message_text: preview,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', args.conversationId)
    .eq('account_id', args.accountId)

  return { whatsapp_message_id: waMessageId }
}

export async function engineSendVoice(args: {
  accountId: string; userId: string; conversationId: string; contactId: string;
  text: string; voiceProfileId?: string; speed?: number;
}): Promise<{ whatsapp_message_id: string }> {
  const speech = await synthesizeSpeech(args.text, args.voiceProfileId || 'woochat-consultant-pt')
  let link = speech.audioUrl
  const match = link.match(/^data:([^;]+);base64,(.+)$/)
  if (match) {
    const path = `account-${args.accountId}/voicebox/${Date.now()}-${crypto.randomUUID()}.ogg`
    const storage = supabaseAdmin().storage.from('chat-media')
    const upload = await storage.upload(path, Buffer.from(match[2], 'base64'), { contentType: match[1] || 'audio/ogg', upsert: false })
    if (upload.error) throw upload.error
    link = storage.getPublicUrl(path).data.publicUrl
  }
  if (!/^https?:\/\//.test(link)) throw new Error('Voicebox did not return a public audio URL')
  return engineSendMedia({ ...args, kind: 'audio', link })
}

interface SendInteractiveButtonsEngineArgs {
  accountId: string
  userId: string
  conversationId: string
  contactId: string
  bodyText: string
  buttons: InteractiveButton[]
  headerText?: string
  footerText?: string
}

interface SendInteractiveListEngineArgs {
  accountId: string
  userId: string
  conversationId: string
  contactId: string
  bodyText: string
  buttonLabel: string
  sections: InteractiveListSection[]
  headerText?: string
  footerText?: string
}

/**
 * Send an interactive-button WhatsApp message from the Flows engine.
 *
 * Persists the outgoing message to `messages` with
 * `content_type='interactive'` and `sender_type='bot'` so the inbox
 * surfaces it with the "Button reply" affordance and the conversation
 * thread reflects the bot's prompt.
 *
 * Returns the Meta message id so the caller (engine) can stash it on
 * the `flow_runs.last_prompt_message_id` field for later reference.
 */
export async function engineSendInteractiveButtons(
  args: SendInteractiveButtonsEngineArgs,
): Promise<{ whatsapp_message_id: string }> {
  return sendInteractiveViaMeta({ ...args, kind: 'buttons' })
}

/**
 * Send an interactive-list WhatsApp message from the Flows engine.
 * Used when the flow needs more than 3 options (Meta's button cap).
 */
export async function engineSendInteractiveList(
  args: SendInteractiveListEngineArgs,
): Promise<{ whatsapp_message_id: string }> {
  return sendInteractiveViaMeta({ ...args, kind: 'list' })
}

type SendInput =
  | (SendInteractiveButtonsEngineArgs & { kind: 'buttons' })
  | (SendInteractiveListEngineArgs & { kind: 'list' })

async function sendInteractiveViaMeta(
  input: SendInput,
): Promise<{ whatsapp_message_id: string }> {
  const db = supabaseAdmin()

  // Scope the contact + whatsapp_config lookups by account_id —
  // same defense-in-depth rationale as automations/meta-send.ts.
  // Migration 017 moved both tables to account-scoped tenancy.
  const { data: contact, error: contactErr } = await db
    .from('contacts')
    .select('id, phone, wa_user_id')
    .eq('id', input.contactId)
    .eq('account_id', input.accountId)
    .maybeSingle()
  if (contactErr || !contact) {
    throw new Error(t('send.contactNotFound'))
  }

  // Same for the conversation the message lands in — see
  // conversation-scope.ts (GHSA-m4fx-g6pr-hrw8).
  await assertConversationInAccount(db, input.conversationId, input.accountId)

  // Phone number, or the business-scoped user ID when Meta has never
  // given us a number for this customer (issue #519).
  const sendTarget = resolveContactSendTarget(contact)
  if (!sendTarget) {
    throw new Error(
      t('send.noWhatsAppAddress', { phone: contact.phone || t('send.none') })
    )
  }
  const sanitized = sendTarget.target

  const conn = await resolveAccountWhatsAppConnection(
    db,
    input.accountId,
    input.conversationId,
  )

  let waMessageId = ''
  let deliveredText = input.bodyText

  if (conn.provider === 'waha') {
    if (input.kind === 'buttons') {
      const headerPart = input.headerText ? `*${input.headerText}*\n\n` : ''
      const footerPart = input.footerText ? `\n\n_${input.footerText}_` : ''
      const buttonsPart = input.buttons
        .map((b, i) => `${i + 1}️⃣ *${b.title}*`)
        .join('\n')
      deliveredText = `${headerPart}${input.bodyText}\n\n${buttonsPart}${footerPart}\n\n👉 _Responda com o número ou título da opção desejada._`
    } else {
      const headerPart = input.headerText ? `*${input.headerText}*\n\n` : ''
      const footerPart = input.footerText ? `\n\n_${input.footerText}_` : ''
      const sectionsPart = input.sections
        .map((s) => {
          const sTitle = s.title ? `📁 *${s.title}*\n` : ''
          const sRows = s.rows
            .map(
              (r, i) =>
                `${i + 1}️⃣ *${r.title}*${r.description ? ` - ${r.description}` : ''}`,
            )
            .join('\n')
          return `${sTitle}${sRows}`
        })
        .join('\n\n')
      deliveredText = `${headerPart}${input.bodyText}\n\n${sectionsPart}${footerPart}\n\n👉 _Responda com o número ou título da opção desejada._`
    }

    const res = await wahaProvider.sendText({
      phoneNumberId: conn.sessionName,
      accessToken: '',
      to: sanitized,
      text: deliveredText,
    })
    waMessageId = res.messageId
  } else {
    const attempt = async (phone: string): Promise<string> => {
      if (input.kind === 'buttons') {
        const r = await sendInteractiveButtons({
          phoneNumberId: conn.phoneNumberId,
          accessToken: conn.accessToken,
          to: phone,
          bodyText: input.bodyText,
          buttons: input.buttons,
          headerText: input.headerText,
          footerText: input.footerText,
        })
        return r.messageId
      }
      const r = await sendInteractiveList({
        phoneNumberId: conn.phoneNumberId,
        accessToken: conn.accessToken,
        to: phone,
        bodyText: input.bodyText,
        buttonLabel: input.buttonLabel,
        sections: input.sections,
        headerText: input.headerText,
        footerText: input.footerText,
      })
      return r.messageId
    }

    const variants = sendTarget.isPhone ? phoneVariants(sanitized) : [sanitized]
    let workingPhone = sanitized
    let lastError: unknown = null
    for (const v of variants) {
      try {
        waMessageId = await attempt(v)
        workingPhone = v
        lastError = null
        break
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (!isRecipientNotAllowedError(msg)) throw err
        lastError = err
      }
    }
    if (lastError) throw lastError

    if (sendTarget.isPhone && workingPhone !== sanitized) {
      await db.from('contacts').update({ phone: workingPhone }).eq('id', contact.id)
    }
  }

  // Persist the bot's prompt to the messages table so it appears in
  // the inbox. content_type='interactive' is supported as of
  // migration 010; sender_type='bot' distinguishes flow sends from
  // manual agent sends (the conversation list preview will pick up
  // last_message_text as a sensible summary).
  //
  // We do NOT set interactive_reply_id here — that column is reserved
  // for the customer's tap on this message, populated by the webhook
  // when their reply arrives. We DO persist the structured payload so
  // the inbox thread re-renders the buttons/rows the bot sent (round-
  // trip), matching the composer + automation send paths.
  const interactivePayload: InteractiveMessagePayload =
    input.kind === 'buttons'
      ? {
          kind: 'buttons',
          body: input.bodyText,
          header: input.headerText,
          footer: input.footerText,
          buttons: input.buttons,
        }
      : {
          kind: 'list',
          body: input.bodyText,
          header: input.headerText,
          footer: input.footerText,
          button_label: input.buttonLabel,
          sections: input.sections,
        }

  const { error: msgErr } = await db.from('messages').insert({
    conversation_id: input.conversationId,
    sender_type: 'bot',
    content_type: 'interactive',
    content_text: deliveredText,
    interactive_payload: interactivePayload,
    message_id: waMessageId,
    status: 'sent',
  })
  if (msgErr) {
    throw new Error(t('send.dbInsertFailed', { message: msgErr.message }))
  }

  await db
    .from('conversations')
    .update({
      last_message_text: deliveredText,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.conversationId)
    .eq('account_id', input.accountId)

  return { whatsapp_message_id: waMessageId }
}
