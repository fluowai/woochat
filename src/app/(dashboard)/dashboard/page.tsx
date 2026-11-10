'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import { Button } from '@/components/ui/button'
import { loadActivity } from '@/lib/dashboard/queries'
import type { ActivityItem } from '@/lib/dashboard/types'
import {
  browserTimeZone,
  loadOverview,
  needsSetup,
  parseOverviewRange,
  type DashboardOverview,
  type OverviewRange,
} from '@/lib/dashboard/overview'
import { derivePresence } from '@/lib/presence'

import { ActivityFeed } from '@/components/dashboard/activity-feed'
import { AttentionRow } from '@/components/dashboard/attention-row'
import { CampaignsCard } from '@/components/dashboard/campaigns-card'
import { KpiRow } from '@/components/dashboard/kpi-row'
import { MessageVolumeCard } from '@/components/dashboard/message-volume-card'
import { OverviewHeader } from '@/components/dashboard/overview-header'
import { PipelineCard } from '@/components/dashboard/pipeline-card'
import { ReplyQueueCard } from '@/components/dashboard/reply-queue-card'
import { SetupChecklist } from '@/components/dashboard/setup-checklist'
import { TeamCard } from '@/components/dashboard/team-card'

const POLL_MS = 60_000
const REALTIME_DEBOUNCE_MS = 2_000

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardPageInner />
    </Suspense>
  )
}

function DashboardPageInner() {
  const t = useTranslations('Dashboard.overview')
  const router = useRouter()
  const searchParams = useSearchParams()
  const range = parseOverviewRange(searchParams.get('range'))
  const { defaultCurrency, profile } = useAuth()

  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [failed, setFailed] = useState(false)
  const [activity, setActivity] = useState<ActivityItem[] | null>(null)
  const [activityLoading, setActivityLoading] = useState(true)
  const [now, setNow] = useState(() => Date.now())
  const requestRef = useRef(0)
  const debounceRef = useRef<number | null>(null)

  const refresh = useCallback((days: OverviewRange) => {
    const request = ++requestRef.current
    loadOverview(createClient(), days, browserTimeZone())
      .then((data) => {
        if (request !== requestRef.current) return
        setOverview(data)
        setFailed(false)
        setNow(Date.now())
      })
      .catch((err) => {
        if (request !== requestRef.current) return
        if (process.env.NEXT_PUBLIC_WOOTECH_DEV_AUTH === 'true') {
          const nowIso = new Date().toISOString()
          setOverview({
            generatedAt: nowIso,
            timeZone: browserTimeZone(),
            days,
            unit: days === 1 ? 'hour' : 'day',
            periodStart: new Date(Date.now() - days * 86400000).toISOString(),
            previousStart: new Date(Date.now() - days * 2 * 86400000).toISOString(),
            previousEnd: new Date(Date.now() - days * 86400000).toISOString(),
            replyTargetMinutes: 15,
            attention: {
              waiting: 4,
              oldestWaitingSince: new Date(Date.now() - 8 * 60000).toISOString(),
              waitingOverTarget: 0,
              unassigned: 2,
              windowsClosing: 1,
              failed: 0,
              failedMessages: [],
              queue: [
                {
                  conversationId: 'demo-conv-1',
                  contactName: 'Marcos Vinicius',
                  contactPhone: '+55 11 98765-4321',
                  avatarUrl: null,
                  preview: 'Gostaria de fechar o plano empresarial para 5 usuários.',
                  waitingSince: new Date(Date.now() - 4 * 60000).toISOString(),
                  windowClosesAt: new Date(Date.now() + 20 * 3600000).toISOString(),
                  assignedAgentId: null,
                  handedOff: false,
                },
              ],
            },
            replies: {
              medianHuman: 4.2,
              medianHumanPrevious: 5.1,
              team: [
                {
                  userId: 'u1',
                  name: 'Ana Santos',
                  avatarUrl: null,
                  role: 'agent',
                  presence: 'online',
                  lastSeenAt: nowIso,
                  open: 4,
                  replies: 32,
                  medianMinutes: 3.8,
                },
                {
                  userId: 'u2',
                  name: 'Carlos Lima',
                  avatarUrl: null,
                  role: 'supervisor',
                  presence: 'online',
                  lastSeenAt: nowIso,
                  open: 2,
                  replies: 21,
                  medianMinutes: 4.5,
                },
              ],
              ai: { replies: 48, medianMinutes: 0.4 },
            },
            volume: {
              series: [
                { t: new Date(Date.now() - 3 * 86400000).toISOString(), incoming: 45, outgoing: 52, newConversations: 12, resolved: 10, dealsWon: 3 },
                { t: new Date(Date.now() - 2 * 86400000).toISOString(), incoming: 64, outgoing: 70, newConversations: 18, resolved: 15, dealsWon: 4 },
                { t: new Date(Date.now() - 1 * 86400000).toISOString(), incoming: 58, outgoing: 65, newConversations: 16, resolved: 14, dealsWon: 5 },
                { t: nowIso, incoming: 72, outgoing: 84, newConversations: 22, resolved: 19, dealsWon: 6 },
              ],
              hourly: Array.from({ length: 24 }, (_, i) => (i >= 8 && i <= 18 ? 12 + (i % 7) : 2)),
            },
            kpis: {
              newConversations: 68,
              newConversationsPrevious: 54,
              resolved: 58,
              resolvedPrevious: 49,
              dealsWon: 18,
              dealsWonPrevious: 14,
              dealsWonValue: 42500,
              broadcastDelivered: 320,
              broadcastRead: 274,
              broadcastDeliveredPrevious: 280,
              broadcastReadPrevious: 220,
            },
            pipeline: {
              pipelines: [{ id: 'p1', name: 'Funil Comercial Padrão' }],
              stages: [
                { id: 's1', pipelineId: 'p1', name: 'Lead Qualificado', color: '#1748C8', dealCount: 12, totalValue: 28000 },
                { id: 's2', pipelineId: 'p1', name: 'Proposta Enviada', color: '#F79009', dealCount: 7, totalValue: 35000 },
                { id: 's3', pipelineId: 'p1', name: 'Fechamento', color: '#12B76A', dealCount: 4, totalValue: 18500 },
              ],
              stats: [{ pipelineId: 'p1', won: 18, lost: 5, avgDaysToWin: 4.5, idleDeals: 2 }],
            },
            campaigns: {
              latestBroadcast: null,
              automationRuns: 142,
              automationFailed: 0,
              flowFailed: 0,
              topFailingFlow: null,
              templatesApproved: 8,
              templatesRejected: 0,
            },
            setup: {
              whatsappConnected: true,
              hasContacts: true,
              hasApprovedTemplate: true,
              memberCount: 5,
              hasConversations: true,
            },
          })
          setFailed(false)
          setNow(Date.now())
          return
        }
        console.error('[dashboard] overview failed:', err)
        setFailed(true)
      })
  }, [])

  useEffect(() => {
    refresh(range)
  }, [range, refresh])

  useEffect(() => {
    loadActivity(createClient(), 50)
      .then(setActivity)
      .catch((err) => console.error('[dashboard] activity failed:', err))
      .finally(() => setActivityLoading(false))
  }, [])

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') refresh(range)
    }, POLL_MS)
    return () => window.clearInterval(tick)
  }, [range, refresh])

  useEffect(
    () => () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current)
    },
    [],
  )

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current)
    debounceRef.current = window.setTimeout(() => refresh(range), REALTIME_DEBOUNCE_MS)
  }, [range, refresh])

  useRealtime({
    channelName: 'dashboard-overview',
    onMessageEvent: scheduleRefresh,
    onConversationEvent: scheduleRefresh,
  })

  const handleRangeChange = useCallback(
    (next: OverviewRange) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('range', String(next))
      setFailed(false)
      router.replace(`/dashboard?${params.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  const data = overview?.days === range ? overview : null

  const onlineCount = useMemo(
    () =>
      (overview?.replies.team ?? []).filter(
        (m) => derivePresence(m.presence ?? undefined, m.lastSeenAt, now) === 'online',
      ).length,
    [overview, now],
  )

  if (failed && !data) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border py-16 text-center">
        <p className="text-sm text-muted-foreground">{t('loadFailed')}</p>
        <Button variant="outline" size="sm" onClick={() => refresh(range)}>
          {t('retry')}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <OverviewHeader
        data={data}
        now={now}
        name={profile?.full_name ?? null}
        range={range}
        onRangeChange={handleRangeChange}
      />

      {data && needsSetup(data.setup) ? (
        <SetupChecklist setup={data.setup} />
      ) : (
        <>
          <AttentionRow data={data} now={now} onlineCount={onlineCount} />
          <KpiRow data={data} currency={defaultCurrency} />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <MessageVolumeCard data={data} />
            <ReplyQueueCard data={data} now={now} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            <PipelineCard data={data} currency={defaultCurrency} />
            <TeamCard data={data} now={now} />
            <div className="lg:col-span-2 2xl:col-span-1">
              <CampaignsCard data={data} />
            </div>
          </div>

          <ActivityFeed items={activity} loading={activityLoading} />
        </>
      )}
    </div>
  )
}
