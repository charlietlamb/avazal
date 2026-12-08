SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "ledger"."event_trigger_cursors" (
	"org_id" text PRIMARY KEY NOT NULL,
	"seq" bigint DEFAULT 0 NOT NULL,
	"epoch" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ledger"."fires" ADD COLUMN "chain_work_id" text;--> statement-breakpoint
ALTER TABLE "ledger"."fires" ADD COLUMN "revision" text;--> statement-breakpoint
ALTER TABLE "ledger"."fires" ADD COLUMN "armed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ledger"."triggers" ADD COLUMN "event_armed_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger"."triggers" ADD COLUMN "legacy_armed_seq" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE FUNCTION ledger.fence_event_trigger_arm() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO ledger.event_trigger_cursors (org_id, epoch) VALUES (OLD.org_id, 1)
      ON CONFLICT (org_id) DO UPDATE SET epoch = ledger.event_trigger_cursors.epoch + 1;
    DELETE FROM ledger.fires WHERE org_id = OLD.org_id AND trigger_id = OLD.id AND per_event;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
    AND NEW.enabled IS NOT DISTINCT FROM OLD.enabled
    AND NEW.enabled_at IS NOT DISTINCT FROM OLD.enabled_at
    AND NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id
    AND NEW.spec IS NOT DISTINCT FROM OLD.spec THEN
    RETURN NEW;
  END IF;

  IF NEW.enabled THEN
    INSERT INTO ledger.watermarks (org_id) VALUES (NEW.org_id) ON CONFLICT DO NOTHING;
    SELECT seq INTO NEW.event_armed_seq FROM ledger.watermarks WHERE org_id = NEW.org_id FOR UPDATE;
    IF TG_OP = 'UPDATE' AND NEW.enabled_at IS DISTINCT FROM OLD.enabled_at THEN
      NEW.legacy_armed_seq := NEW.event_armed_seq;
    END IF;
  END IF;

  INSERT INTO ledger.event_trigger_cursors (org_id, epoch) VALUES (NEW.org_id, 1)
    ON CONFLICT (org_id) DO UPDATE SET epoch = ledger.event_trigger_cursors.epoch + 1;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER fence_event_trigger_arm
BEFORE INSERT OR UPDATE OR DELETE ON ledger.triggers
FOR EACH ROW EXECUTE FUNCTION ledger.fence_event_trigger_arm();
--> statement-breakpoint
CREATE FUNCTION ledger.fence_legacy_trigger_fire() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ledger.triggers t
    JOIN ledger.events e ON e.org_id = t.org_id AND e.id = NEW.event_id
    WHERE t.org_id = NEW.org_id AND t.id = NEW.trigger_id
      AND t.legacy_armed_seq > 0 AND e.seq <= t.legacy_armed_seq
  ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER fence_legacy_trigger_fire
BEFORE INSERT ON ledger.fires
FOR EACH ROW WHEN (NOT NEW.per_event) EXECUTE FUNCTION ledger.fence_legacy_trigger_fire();
