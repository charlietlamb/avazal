ALTER TABLE "account" ADD COLUMN "gmail_grant_generation" uuid;--> statement-breakpoint
ALTER TABLE "mail_messages" ADD COLUMN "gmail_added_grant_generation" uuid;--> statement-breakpoint
CREATE OR REPLACE FUNCTION bump_gmail_credential_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.provider_id = 'gmail' THEN
    IF TG_OP = 'UPDATE'
      AND OLD.provider_id = 'gmail'
      AND NEW.gmail_credential_version IS NOT NULL
      AND NEW.gmail_credential_version IS DISTINCT FROM OLD.gmail_credential_version
      AND ROW(NEW.id, NEW.user_id, NEW.account_id, NEW.scope)
        IS NOT DISTINCT FROM ROW(OLD.id, OLD.user_id, OLD.account_id, OLD.scope)
    THEN
      NEW.gmail_grant_generation := coalesce(OLD.gmail_grant_generation, gen_random_uuid());
    ELSE
      NEW.gmail_credential_version := gen_random_uuid();
      NEW.gmail_grant_generation := gen_random_uuid();
    END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.provider_id = 'gmail' THEN
    NEW.gmail_credential_version := gen_random_uuid();
    NEW.gmail_grant_generation := NULL;
  END IF;
  RETURN NEW;
END
$$;
