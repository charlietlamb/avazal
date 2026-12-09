ALTER TABLE "account" ADD COLUMN "gmail_credential_version" uuid;
--> statement-breakpoint
CREATE FUNCTION bump_gmail_credential_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.provider_id = 'gmail' OR (TG_OP = 'UPDATE' AND OLD.provider_id = 'gmail') THEN
    NEW.gmail_credential_version := gen_random_uuid();
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER bump_gmail_credential_version
BEFORE INSERT OR UPDATE OF id, provider_id, user_id, account_id, scope, access_token,
  refresh_token, id_token, access_token_expires_at, refresh_token_expires_at
ON "account" FOR EACH ROW EXECUTE FUNCTION bump_gmail_credential_version();
