-- Agenda nativa multi-nicho: serviços, profissionais e regras semanais.
CREATE TABLE IF NOT EXISTS public.scheduling_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 5 AND 1440),
  price numeric(12,2) CHECK (price IS NULL OR price >= 0),
  buffer_minutes integer NOT NULL DEFAULT 0 CHECK (buffer_minutes BETWEEN 0 AND 240),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
  ,CONSTRAINT scheduling_services_account_name UNIQUE (account_id, name)
);

CREATE TABLE IF NOT EXISTS public.scheduling_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  user_id uuid,
  name text NOT NULL,
  role text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.scheduling_staff_services (
  staff_id uuid NOT NULL REFERENCES public.scheduling_staff(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.scheduling_services(id) ON DELETE CASCADE,
  PRIMARY KEY (staff_id, service_id)
);

CREATE TABLE IF NOT EXISTS public.scheduling_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.scheduling_staff(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  is_active boolean NOT NULL DEFAULT true,
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_sched_services_account ON public.scheduling_services(account_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sched_staff_account ON public.scheduling_staff(account_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sched_availability_account ON public.scheduling_availability(account_id, staff_id, weekday);

ALTER TABLE public.scheduling_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduling_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduling_staff_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduling_availability ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS scheduling_services_access ON public.scheduling_services;
CREATE POLICY scheduling_services_access ON public.scheduling_services FOR ALL USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
DROP POLICY IF EXISTS scheduling_staff_access ON public.scheduling_staff;
CREATE POLICY scheduling_staff_access ON public.scheduling_staff FOR ALL USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
DROP POLICY IF EXISTS scheduling_staff_services_access ON public.scheduling_staff_services;
CREATE POLICY scheduling_staff_services_access ON public.scheduling_staff_services FOR ALL USING (
  EXISTS (SELECT 1 FROM public.scheduling_staff s WHERE s.id = staff_id AND (is_account_member(s.account_id) OR (SELECT is_platform_member('mega_admin'))))
);
DROP POLICY IF EXISTS scheduling_availability_access ON public.scheduling_availability;
CREATE POLICY scheduling_availability_access ON public.scheduling_availability FOR ALL USING (is_account_member(account_id) OR (SELECT is_platform_member('mega_admin')));
