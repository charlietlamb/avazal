CREATE FUNCTION "member_is_owner"(role text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
	SELECT 'owner' = ANY(string_to_array(replace(role, ' ', ''), ','))
$$;
--> statement-breakpoint
CREATE FUNCTION "member_keeps_an_owner"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF NOT "member_is_owner"(OLD.role) OR (TG_OP = 'UPDATE' AND "member_is_owner"(NEW.role)) THEN
		RETURN NULL;
	END IF;
	PERFORM 1 FROM "organization" WHERE id = OLD.organization_id FOR NO KEY UPDATE;
	IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM "user" WHERE id = OLD.user_id) THEN
		RETURN NULL;
	END IF;
	IF EXISTS (SELECT 1 FROM "member" WHERE organization_id = OLD.organization_id)
		AND NOT EXISTS (
			SELECT 1 FROM "member" WHERE organization_id = OLD.organization_id AND "member_is_owner"(role)
		) THEN
		RAISE EXCEPTION 'a workspace with members needs an owner'
			USING ERRCODE = 'check_violation', CONSTRAINT = 'member_keeps_an_owner', TABLE = 'member';
	END IF;
	RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "member_keeps_an_owner" AFTER DELETE OR UPDATE OF "role" ON "member" FOR EACH ROW EXECUTE FUNCTION "member_keeps_an_owner"();
