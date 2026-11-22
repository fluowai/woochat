-- Reseller-created customer accounts do not have an authenticated owner yet.
-- The invited admin becomes a member when redeem_invitation() is completed.
ALTER TABLE accounts
  ALTER COLUMN owner_user_id DROP NOT NULL;
