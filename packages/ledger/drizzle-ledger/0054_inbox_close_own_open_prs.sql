UPDATE "ledger"."asks" AS a SET "until_seq" = nextval('ledger.seq')
FROM "ledger"."events" AS e
WHERE a."until_seq" IS NULL
  AND a."reason" = 'pr'
  AND e."org_id" = a."org_id"
  AND e."id" = a."last_event_id"
  AND e."type" IN ('github.pull_request.opened', 'github.pull_request.reopened');
