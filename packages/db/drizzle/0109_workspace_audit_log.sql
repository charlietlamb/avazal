CREATE TABLE "audit_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"organization_id" text NOT NULL,
	"at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"actor" jsonb NOT NULL,
	"kind" text NOT NULL,
	"event" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "audit_events_organization_at_id_idx" ON "audit_events" USING btree ("organization_id","at" DESC NULLS LAST,"id" DESC NULLS LAST);
--> statement-breakpoint
CREATE FUNCTION audit_events_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.at < CURRENT_TIMESTAMP - INTERVAL '400 days' THEN
      RETURN OLD;
    END IF;
  END IF;
  RAISE EXCEPTION 'audit events are append-only for 400 days';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audit_events_immutable BEFORE UPDATE OR DELETE ON audit_events
FOR EACH ROW EXECUTE FUNCTION audit_events_immutable();
--> statement-breakpoint
CREATE TRIGGER audit_events_no_truncate BEFORE TRUNCATE ON audit_events
FOR EACH STATEMENT EXECUTE FUNCTION audit_events_immutable();
--> statement-breakpoint
CREATE FUNCTION audit_key_organization(metadata text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  RETURN NULLIF(metadata::jsonb ->> 'organizationId', '');
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION capture_workspace_security_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  row_data jsonb;
  before_data jsonb;
  org_id text;
  event_kind text;
  details jsonb;
  actor_data jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row_data := to_jsonb(OLD);
  ELSE
    row_data := to_jsonb(NEW);
  END IF;
  IF TG_OP = 'UPDATE' THEN
    before_data := to_jsonb(OLD);
  END IF;
  org_id := row_data ->> 'organization_id';
  details := jsonb_build_object('resourceId', row_data ->> 'id');
  actor_data := COALESCE(NULLIF(current_setting('avazal.audit_actor', true), '')::jsonb,
    '{"_tag":"System","source":"database"}'::jsonb);

  CASE TG_TABLE_NAME
    WHEN 'member' THEN
      details := details || jsonb_build_object('userId', row_data ->> 'user_id', 'role', row_data ->> 'role');
      IF TG_OP = 'INSERT' THEN event_kind := 'MemberJoined';
      ELSIF TG_OP = 'DELETE' THEN event_kind := 'MemberRemoved';
      ELSIF NEW.role IS DISTINCT FROM OLD.role THEN
        event_kind := 'RoleChanged';
        details := details || jsonb_build_object('previousRole', OLD.role);
      END IF;
    WHEN 'invitation' THEN
      IF TG_OP = 'INSERT' THEN event_kind := 'InvitationCreated';
      ELSIF TG_OP = 'DELETE' THEN event_kind := 'InvitationDeleted';
      ELSIF (NEW.status, NEW.role, NEW.expires_at) IS DISTINCT FROM (OLD.status, OLD.role, OLD.expires_at) THEN
        event_kind := 'InvitationChanged';
        details := details || jsonb_build_object('status', NEW.status);
      END IF;
    WHEN 'session' THEN
      org_id := row_data ->> 'active_organization_id';
      details := details || jsonb_build_object('userId', row_data ->> 'user_id');
      IF TG_OP = 'INSERT' THEN event_kind := 'SessionCreated';
      ELSIF TG_OP = 'DELETE' THEN event_kind := 'SessionDeleted';
      ELSIF NEW.active_organization_id IS DISTINCT FROM OLD.active_organization_id THEN
        IF OLD.active_organization_id IS NOT NULL THEN
          INSERT INTO audit_events (organization_id, actor, kind, event)
          VALUES (OLD.active_organization_id, actor_data, 'SessionDeactivated',
            details || jsonb_build_object('_tag', 'SessionDeactivated'));
        END IF;
        event_kind := 'SessionActivated';
      END IF;
    WHEN 'apikey' THEN
      org_id := audit_key_organization(row_data ->> 'metadata');
      details := details || jsonb_build_object('userId', row_data ->> 'reference_id');
      IF TG_OP = 'INSERT' THEN event_kind := 'KeyCreated';
      ELSIF TG_OP = 'DELETE' THEN event_kind := 'KeyRevoked';
      ELSIF (NEW.enabled, NEW.permissions, NEW.expires_at, NEW.metadata) IS DISTINCT FROM (OLD.enabled, OLD.permissions, OLD.expires_at, OLD.metadata) THEN
        event_kind := 'KeyChanged';
      END IF;
    WHEN 'mail_accounts', 'chat_accounts' THEN
      details := details || jsonb_build_object(
        'userId', row_data ->> 'user_id',
        'provider', CASE WHEN TG_TABLE_NAME = 'mail_accounts' THEN 'mail' ELSE 'chat' END,
        'status', row_data ->> 'status'
      );
      IF TG_OP = 'INSERT' THEN event_kind := 'ConnectionCreated';
      ELSIF TG_OP = 'DELETE' THEN event_kind := 'ConnectionDeleted';
      ELSIF (row_data -> 'status', row_data -> 'scope', row_data -> 'auth_account_id')
        IS DISTINCT FROM (before_data -> 'status', before_data -> 'scope', before_data -> 'auth_account_id') THEN
        event_kind := 'ConnectionChanged';
      END IF;
    WHEN 'mail_outbox' THEN
      IF NEW.status = 'sent' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'sent') THEN
        event_kind := 'MailSent';
        details := details || jsonb_build_object('userId', NEW.user_id, 'accountId', NEW.account_id);
      END IF;
    WHEN 'organization' THEN
      org_id := row_data ->> 'id';
      IF TG_OP = 'DELETE' THEN event_kind := 'OrganizationDeleted';
      ELSIF NEW.auto_join_domain IS DISTINCT FROM OLD.auto_join_domain THEN
        event_kind := 'AutoJoinChanged';
        details := details || jsonb_build_object('enabled', NEW.auto_join_domain IS NOT NULL);
      END IF;
  END CASE;

  IF event_kind IS NOT NULL AND org_id IS NOT NULL THEN
    INSERT INTO audit_events (organization_id, actor, kind, event)
    VALUES (org_id, actor_data, event_kind, details || jsonb_build_object('_tag', event_kind));
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER member_audit AFTER INSERT OR UPDATE OR DELETE ON member
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER invitation_audit AFTER INSERT OR UPDATE OR DELETE ON invitation
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER session_audit AFTER INSERT OR UPDATE OF active_organization_id OR DELETE ON session
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER apikey_audit AFTER INSERT OR UPDATE OR DELETE ON apikey
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER mail_accounts_audit AFTER INSERT OR UPDATE OR DELETE ON mail_accounts
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER chat_accounts_audit AFTER INSERT OR UPDATE OR DELETE ON chat_accounts
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER mail_outbox_audit AFTER INSERT OR UPDATE ON mail_outbox
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();
--> statement-breakpoint
CREATE TRIGGER organization_audit AFTER UPDATE OR DELETE ON organization
FOR EACH ROW EXECUTE FUNCTION capture_workspace_security_event();