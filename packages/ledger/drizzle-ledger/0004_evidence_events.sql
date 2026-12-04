CREATE FUNCTION "ledger"."link_log_evidence_events"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	cited text;
BEGIN
	FOR cited IN SELECT item->>'eventId' FROM jsonb_array_elements(NEW.evidence) AS item LOOP
		PERFORM 1 FROM "ledger"."events" e WHERE e.org_id = NEW.org_id AND e.id = cited FOR KEY SHARE;
		IF NOT FOUND THEN
			RAISE EXCEPTION 'link_log evidence names an event that is not in ledger.events'
				USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'link_log_evidence_event_fk', TABLE = 'link_log', SCHEMA = 'ledger';
		END IF;
	END LOOP;
	RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "link_log_evidence_event_fk" AFTER INSERT OR UPDATE OF "evidence", "org_id" ON "ledger"."link_log" FOR EACH ROW EXECUTE FUNCTION "ledger"."link_log_evidence_events"();
--> statement-breakpoint
CREATE FUNCTION "ledger"."events_cited_as_evidence"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF current_setting('transaction_isolation') <> 'read committed' THEN
		RAISE EXCEPTION 'ledger.events rows are deleted or re-keyed only under read committed, so a citation committed after the snapshot is seen'
			USING ERRCODE = 'serialization_failure', TABLE = 'events', SCHEMA = 'ledger';
	END IF;
	IF EXISTS (
		SELECT 1 FROM "ledger"."link_log" l
		WHERE l.org_id = OLD.org_id AND l.evidence @> jsonb_build_array(jsonb_build_object('eventId', OLD.id))
	) THEN
		RAISE EXCEPTION 'ledger.events row is cited as link_log evidence'
			USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'link_log_evidence_event_fk', TABLE = 'events', SCHEMA = 'ledger';
	END IF;
	RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "events_cited_as_evidence" AFTER DELETE OR UPDATE OF "id", "org_id" ON "ledger"."events" FOR EACH ROW EXECUTE FUNCTION "ledger"."events_cited_as_evidence"();
