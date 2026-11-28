'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { toast } from 'sonner';
import { MessageTemplate } from '@/types';
import { Step1ChooseTemplate } from '@/components/broadcasts/step1-choose-template';
import type { CampaignProductContext } from '@/components/broadcasts/step1-choose-template';
import { Step2SelectAudience } from '@/components/broadcasts/step2-select-audience';
import { Step3Personalize } from '@/components/broadcasts/step3-personalize';
import { Step4ScheduleSend } from '@/components/broadcasts/step4-schedule-send';
import {
  useBroadcastSending,
  type AudienceConfig,
  type CampaignIntervals,
  type CampaignReplyAgentRef,
} from '@/hooks/use-broadcast-sending';
import { Check, Megaphone } from 'lucide-react';
import { useTranslations } from 'next-intl';

export default function NewBroadcastPage() {
  const router = useRouter();
  const t = useTranslations('Broadcasts.new');
  const { accountId } = useAuth();
  const { createAndSendBroadcast, isProcessing, progress } = useBroadcastSending();

  const [currentStep, setCurrentStep] = useState(0);
  const [mode, setMode] = useState<'custom_text' | 'template'>('custom_text');
  const [customMessages, setCustomMessages] = useState<string[]>([
    'Olá {{nome}}, tudo bem? Notei a {{empresa}} em {{cidade}} e gostaria de saber se faz sentido conversarmos sobre como otimizar seu atendimento comercial.',
  ]);
  const [template, setTemplate] = useState<MessageTemplate | null>(null);
  const [audience, setAudience] = useState<AudienceConfig>({ type: 'prospecting' });
  const [variables, setVariables] = useState<
    Record<string, { type: 'static' | 'field' | 'custom_field'; value: string }>
  >({});
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [name, setName] = useState('');
  const [intervals, setIntervals] = useState<CampaignIntervals>({
    minDelaySec: 15,
    maxDelaySec: 45,
    batchSize: 15,
    batchPauseSec: 90,
  });
  const [replyAgent, setReplyAgent] = useState<CampaignReplyAgentRef | null>(null);
  const [productContext, setProductContext] = useState<CampaignProductContext>({
    type: 'service', name: '', description: '', offer: '', audience: '',
  });

  const activeSteps =
    mode === 'custom_text'
      ? [
          { label: 'Mensagem & IA', idx: 0 },
          { label: 'Lista / Público', idx: 1 },
          { label: 'Intervalos & Agente', idx: 3 },
        ]
      : [
          { label: t('steps.template'), idx: 0 },
          { label: t('steps.audience'), idx: 1 },
          { label: t('steps.personalize'), idx: 2 },
          { label: t('steps.send'), idx: 3 },
        ];

  async function handleSend() {
    if (mode === 'template' && !template) return;

    try {
      const broadcastId = await createAndSendBroadcast({
        name,
        mode,
        template,
        customMessages,
        audience,
        variables,
        headerMediaUrl,
        intervals,
        replyAgent,
        productContext,
      });
      router.push(`/broadcasts/${broadcastId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : t('broadcastFailed');
      console.error('Campaign failed:', err);
      toast.error(message);
    }
  }

  async function handleSaveDraft() {
    if (!name.trim()) {
      toast.error(t('toastGiveName'));
      return;
    }
    if (mode === 'template' && !template) {
      toast.error('Selecione um modelo primeiro.');
      return;
    }

    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) {
      toast.error(t('toastNotSignedIn'));
      return;
    }
    if (!accountId) {
      toast.error(t('toastNotLinked'));
      return;
    }

    const { error } = await supabase.from('broadcasts').insert({
      user_id: user.id,
      account_id: accountId,
      name: name.trim(),
      template_name: mode === 'custom_text' ? 'custom_ai_campaign' : template!.name,
      template_language: mode === 'custom_text' ? 'pt_BR' : (template!.language ?? 'en_US'),
      template_variables:
        mode === 'custom_text' ? { mode: 'custom_text', variations: customMessages } : variables,
      audience_filter: {
        type: audience.type,
        tagIds: audience.tagIds,
        intervals,
        replyAgent,
        productContext,
      },
      status: 'draft',
      total_recipients: 0,
      sent_count: 0,
      delivered_count: 0,
      read_count: 0,
      replied_count: 0,
      failed_count: 0,
    });

    if (error) {
      toast.error(t('toastFailedDraft', { error: error.message }));
      return;
    }
    toast.success(t('toastDraftSaved'));
    router.push('/broadcasts');
  }

  const currentVisualPos = activeSteps.findIndex((s) => s.idx === currentStep);

  return (
    <div className="mx-auto max-w-4xl space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Megaphone className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Nova Campanha</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Crie campanhas com IA a partir de listas prospectadas ou planilhas enviadas, configure intervalos e vincule um agente para responder leads.
          </p>
        </div>
      </div>

      {/* Step Indicator */}
      <div className="flex items-center justify-between pt-2">
        {activeSteps.map((step, index) => {
          const isActive = index === currentVisualPos;
          const isCompleted = index < currentVisualPos;

          return (
            <div key={step.idx} className="flex flex-1 items-center">
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-all ${
                    isCompleted
                      ? 'bg-primary text-primary-foreground'
                      : isActive
                        ? 'border-2 border-primary bg-primary/10 text-primary'
                        : 'border border-border bg-muted text-muted-foreground'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
                </div>
                <span
                  className={`hidden text-sm font-medium sm:block ${
                    isActive
                      ? 'text-foreground'
                      : isCompleted
                        ? 'text-primary'
                        : 'text-muted-foreground'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {index < activeSteps.length - 1 && (
                <div
                  className={`mx-3 h-px flex-1 ${
                    index < currentVisualPos ? 'bg-primary' : 'bg-muted'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Step Content */}
      <div className="relative min-h-[400px]">
        <div
          className="transition-all duration-300 ease-in-out"
          style={{
            opacity: isProcessing ? 0.6 : 1,
            pointerEvents: isProcessing ? 'none' : 'auto',
          }}
        >
          {currentStep === 0 && (
            <Step1ChooseTemplate
              mode={mode}
              onModeChange={setMode}
              customMessages={customMessages}
              onCustomMessagesChange={setCustomMessages}
              selectedTemplate={template}
              onSelect={setTemplate}
              onNext={() => setCurrentStep(1)}
              onBack={() => router.push('/broadcasts')}
              productContext={productContext}
              onProductContextChange={setProductContext}
            />
          )}
          {currentStep === 1 && (
            <Step2SelectAudience
              audience={audience}
              onUpdate={setAudience}
              onNext={() => setCurrentStep(mode === 'custom_text' ? 3 : 2)}
              onBack={() => setCurrentStep(0)}
            />
          )}
          {currentStep === 2 && template && (
            <Step3Personalize
              template={template}
              variables={variables}
              onUpdate={setVariables}
              headerMediaUrl={headerMediaUrl}
              onHeaderMediaUrlChange={setHeaderMediaUrl}
              onNext={() => setCurrentStep(3)}
              onBack={() => setCurrentStep(1)}
            />
          )}
          {currentStep === 3 && (mode === 'custom_text' || template) && (
            <Step4ScheduleSend
              name={name}
              onNameChange={setName}
              mode={mode}
              customMessagesCount={customMessages.filter((m) => m.trim()).length}
              template={template}
              audience={audience}
              intervals={intervals}
              onIntervalsChange={setIntervals}
              replyAgent={replyAgent}
              onReplyAgentChange={setReplyAgent}
              productContext={productContext}
              onSend={handleSend}
              onSaveDraft={handleSaveDraft}
              onBack={() => setCurrentStep(mode === 'custom_text' ? 1 : 2)}
              isProcessing={isProcessing}
              progress={progress}
            />
          )}
        </div>
      </div>
    </div>
  );
}
