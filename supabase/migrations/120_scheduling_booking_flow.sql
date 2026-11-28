ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.scheduling_services(id) ON DELETE SET NULL;
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS staff_id uuid REFERENCES public.scheduling_staff(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.scheduling_booking_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  title text NOT NULL DEFAULT 'Agende seu atendimento',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduling_booking_pages_account ON public.scheduling_booking_pages(account_id);
ALTER TABLE public.scheduling_booking_pages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS scheduling_booking_pages_access ON public.scheduling_booking_pages;
CREATE POLICY scheduling_booking_pages_access ON public.scheduling_booking_pages FOR ALL USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
