# Relatório — Voicebox por revenda, cliente e canal

Data: 22/11/2026

## Análise

O WACRM já possuía síntese de voz, transcrição, configuração por conta e seleção de perfil no composer. Faltavam catálogo de vozes próprias, consentimento, persistência de perfis e escolha de quais números WhatsApp poderiam responder por voz. A arquitetura existente usa `accounts` como tenant e `whatsapp_channels` como números da conta; a entrega reaproveita esse isolamento.

## Implementado

- Migração aditiva `097_voicebox_profiles_channels.sql` com `voicebox_profiles` e `voicebox_channel_bindings`, RLS por conta e vínculo opcional com um canal.
- API tenant-scoped `GET/POST /api/voice/profiles`: lista perfis e recebe áudio privado de até 25 MB, exigindo confirmação explícita de direitos/autorização.
- API tenant-scoped `GET/PUT /api/voice/channels`: lista canais e salva voz habilitada, perfil e modo de resposta (`text`, `voice`, `text_and_voice`).
- Painel `Configurações › Voz WooChat`: upload da voz própria, declaração de consentimento e seleção por canal.
- Bundle `supabase/000_FULL_DATABASE_SETUP.sql` regenerado.

## Segurança e limites

As chaves do Voicebox continuam somente no backend. O arquivo é armazenado no bucket privado `voice-profiles` via service role e nunca é exposto no navegador. O endpoint de upload registra ator e horário do consentimento. A remoção/revogação e a chamada provider-specific para criação do perfil no daemon ainda precisam ser fechadas após confirmar o contrato da versão implantada do Voicebox (`/profiles` pode variar entre builds).

## Verificação

- `git diff --check`: executado sem erros de whitespace.
- Bundle de migrações: regenerado com sucesso.
- `npm run typecheck` e ESLint direcionado foram iniciados, mas ficaram sem saída no limite operacional do Windows; não foram declarados aprovados.
- Homologação necessária: aplicar a migração no Supabase, criar o bucket privado `voice-profiles`, testar upload real, revogação, síntese e envio PTT no WAHA.
