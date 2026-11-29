-- NULL keeps plans without an approved commercial price out of checkout.
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS price_cents integer CHECK (price_cents > 0);
ALTER TABLE public.billing_checkout_sessions
  ADD COLUMN IF NOT EXISTS payment_connection_id uuid,
  ADD COLUMN IF NOT EXISTS payment_environment text CHECK (payment_environment IN ('sandbox', 'production'));

CREATE OR REPLACE FUNCTION public.settle_billing_checkout(
  p_checkout_id uuid, p_provider text, p_session_id text,
  p_amount_cents integer, p_payment_id text
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  checkout public.billing_checkout_sessions%ROWTYPE;
BEGIN
  SELECT * INTO STRICT checkout FROM public.billing_checkout_sessions
    WHERE id = p_checkout_id AND provider = p_provider AND provider_session_id = p_session_id
    FOR UPDATE;
  IF checkout.amount_cents IS DISTINCT FROM p_amount_cents OR checkout.payment_connection_id IS NULL THEN
    RAISE EXCEPTION 'Checkout amount or payment connection mismatch';
  END IF;
  IF checkout.status <> 'pending' THEN
    RETURN false;
  END IF;

  INSERT INTO public.subscriptions (account_id, plan_id, status, current_period_start, current_period_end,
                                    cancel_at_period_end, updated_at)
    VALUES (checkout.account_id, checkout.plan_id, 'active', now(), now() + interval '30 days', false, now())
    ON CONFLICT (account_id) DO UPDATE SET plan_id = excluded.plan_id, status = excluded.status,
      current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end,
      cancel_at_period_end = false, updated_at = excluded.updated_at;
  UPDATE public.billing_checkout_sessions SET status = 'paid', paid_at = now(), updated_at = now()
    WHERE id = checkout.id;
  INSERT INTO public.payment_webhook_events (provider, provider_event_id, payload, processed_at)
    VALUES (p_provider, 'settled:' || p_payment_id, jsonb_build_object('checkout_id', checkout.id), now());
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.settle_billing_checkout(uuid,text,text,integer,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_billing_checkout(uuid,text,text,integer,text) TO service_role;
