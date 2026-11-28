-- Adds operational account roles and enforces role-based inbox visibility.

ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'coordinator';
ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'supervisor';
ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'bko';
ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'quality';
