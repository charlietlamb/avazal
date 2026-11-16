INSERT INTO "chat_thread_states" ("account_id", "conversation_id", "root_message_id", "organization_id", "following", "source")
SELECT DISTINCT "chat_accounts"."id", "chat_messages"."conversation_id", "chat_messages"."thread_root_id", "chat_accounts"."organization_id", true, 'avazal'
FROM "chat_messages"
INNER JOIN "chat_accounts"
  ON "chat_accounts"."workspace_id" = "chat_messages"."workspace_id"
  AND "chat_accounts"."member_external_id" = "chat_messages"."author_external_id"
  AND "chat_accounts"."status" = 'active'
WHERE "chat_messages"."thread_root_id" IS NOT NULL
  AND ("chat_messages"."thread_root_id" <> "chat_messages"."external_id" OR "chat_messages"."reply_count" > 0)
ON CONFLICT ("account_id", "conversation_id", "root_message_id") DO UPDATE SET "following" = true
WHERE "chat_thread_states"."source" = 'avazal';
