CREATE TEMPORARY TABLE "concept_scope_map" ("old" text NOT NULL, "new" text NOT NULL) ON COMMIT DROP;
--> statement-breakpoint
INSERT INTO "concept_scope_map" ("old", "new") VALUES
  ('mail:read', 'messages:read'),
  ('mail:read', 'settings:read'),
  ('mail:write', 'messages:write'),
  ('mail:write', 'settings:write'),
  ('mail:send', 'messages:send'),
  ('chat:read', 'messages:read'),
  ('chat:read', 'tasks:read'),
  ('chat:read', 'people:read'),
  ('chat:read', 'automations:read'),
  ('chat:read', 'settings:read'),
  ('chat:write', 'messages:write'),
  ('chat:write', 'messages:send'),
  ('chat:write', 'tasks:write'),
  ('chat:write', 'people:write'),
  ('chat:write', 'automations:write'),
  ('chat:write', 'settings:write'),
  ('calendar:read', 'events:read'),
  ('calendar:read', 'settings:read'),
  ('calendar:write', 'events:write'),
  ('calendar:write', 'settings:write'),
  ('contacts:read', 'people:read'),
  ('contacts:write', 'people:write'),
  ('linear:read', 'tasks:read'),
  ('linear:write', 'tasks:write');
--> statement-breakpoint
UPDATE "agent_identities" SET "permissions" = (
  SELECT coalesce(jsonb_agg(DISTINCT "scope" ORDER BY "scope"), '[]'::jsonb)
  FROM (
    SELECT coalesce("map"."new", "held"."scope") AS "scope"
    FROM jsonb_array_elements_text("agent_identities"."permissions") AS "held"("scope")
    LEFT JOIN "concept_scope_map" AS "map" ON "map"."old" = "held"."scope"
  ) AS "mapped"
)
WHERE "permissions" ?| ARRAY(SELECT "old" FROM "concept_scope_map");
--> statement-breakpoint
UPDATE "apikey" SET "permissions" = (
  SELECT jsonb_object_agg("resource", "actions" ORDER BY "resource")::text
  FROM (
    SELECT split_part("scope", ':', 1) AS "resource",
      jsonb_agg(DISTINCT split_part("scope", ':', 2) ORDER BY split_part("scope", ':', 2)) AS "actions"
    FROM (
      SELECT coalesce("map"."new", "held"."resource" || ':' || "action"."name") AS "scope"
      FROM jsonb_each("apikey"."permissions"::jsonb) AS "held"("resource", "actions")
      CROSS JOIN LATERAL jsonb_array_elements_text("held"."actions") AS "action"("name")
      LEFT JOIN "concept_scope_map" AS "map" ON "map"."old" = "held"."resource" || ':' || "action"."name"
    ) AS "mapped"
    GROUP BY 1
  ) AS "grouped"
)
WHERE "permissions" IS NOT NULL
  AND "permissions"::jsonb ?| ARRAY(SELECT DISTINCT split_part("old", ':', 1) FROM "concept_scope_map");
--> statement-breakpoint
UPDATE "agent_runs" SET "preapproved" = (
  SELECT jsonb_agg(
    CASE WHEN "held"."item" = '"messages_send"'::jsonb THEN '"messages_create"'::jsonb ELSE "held"."item" END
    ORDER BY "held"."position"
  )
  FROM jsonb_array_elements("agent_runs"."preapproved") WITH ORDINALITY AS "held"("item", "position")
)
WHERE "preapproved" @> '["messages_send"]'::jsonb;
