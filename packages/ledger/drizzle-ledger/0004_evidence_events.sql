CREATE FUNCTION "ledger"."link_log_evidence_events"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM jsonb_array_elements(NEW.evidence) AS item
		WHERE NOT EXISTS (
			SELECT 1 FROM "ledger"."events" e
			WHERE e.org_id = NEW.org_id AND e.id = item->>'eventId'
		)
	) THEN
		RAISE EXCEPTION 'link_log evidence names an event that is not in ledger.events'
			USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'link_log_evidence_event_fk', TABLE = 'link_log', SCHEMA = 'ledger';
	END IF;
	RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "link_log_evidence_event_fk" AFTER INSERT OR UPDATE OF "evidence", "org_id" ON "ledger"."link_log" FOR EACH ROW EXECUTE FUNCTION "ledger"."link_log_evidence_events"();
