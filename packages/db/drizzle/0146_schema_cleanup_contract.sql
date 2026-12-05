DROP TABLE "people_profiles" CASCADE;--> statement-breakpoint
DROP TABLE "github_install_intent" CASCADE;--> statement-breakpoint
DROP TABLE "linear_connect_intent" CASCADE;--> statement-breakpoint
DROP TABLE "google_sync_states" CASCADE;--> statement-breakpoint
DROP TABLE "work_development_suggestion" CASCADE;--> statement-breakpoint
ALTER TABLE "access_grants" DROP COLUMN "card_workspace_id";--> statement-breakpoint
ALTER TABLE "access_grants" DROP COLUMN "card_channel_id";--> statement-breakpoint
ALTER TABLE "access_grants" DROP COLUMN "card_ts";--> statement-breakpoint
ALTER TABLE "agent_artifacts" DROP COLUMN "conversation_id";--> statement-breakpoint
ALTER TABLE "agent_artifacts" DROP COLUMN "thread_root_id";--> statement-breakpoint
ALTER TABLE "calendar_events" DROP COLUMN "etag";--> statement-breakpoint
ALTER TABLE "calendar_events" DROP COLUMN "remote_updated_at";--> statement-breakpoint
ALTER TABLE "chat_accounts" DROP COLUMN "permission_requested_at";--> statement-breakpoint
ALTER TABLE "chat_tracking" DROP COLUMN "requester_member_id";--> statement-breakpoint
ALTER TABLE "chat_tracking" DROP COLUMN "nudge_at";--> statement-breakpoint
ALTER TABLE "chat_tracking" DROP COLUMN "work_item_id";--> statement-breakpoint
ALTER TABLE "chat_tracking" DROP COLUMN "told_message_id";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "internal";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "document_sync_operations" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "github_installation" DROP COLUMN "github_owner_id";--> statement-breakpoint
ALTER TABLE "github_installation" DROP COLUMN "bound_at";--> statement-breakpoint
ALTER TABLE "linear_connection" DROP COLUMN "connected_at";--> statement-breakpoint
ALTER TABLE "linear_delivery" DROP COLUMN "linear_organization_id";--> statement-breakpoint
ALTER TABLE "linear_delivery" DROP COLUMN "type";--> statement-breakpoint
ALTER TABLE "linear_delivery" DROP COLUMN "action";--> statement-breakpoint
ALTER TABLE "linear_delivery" DROP COLUMN "entity_id";--> statement-breakpoint
ALTER TABLE "linear_delivery" DROP COLUMN "issue_id";--> statement-breakpoint
ALTER TABLE "linear_delivery" DROP COLUMN "received_at";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "from_person";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "needs_reply";--> statement-breakpoint
ALTER TABLE "mail_classifications" DROP COLUMN "model";--> statement-breakpoint
ALTER TABLE "mail_compose_drafts" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "mail_drafts" DROP COLUMN "model";--> statement-breakpoint
ALTER TABLE "mail_drafts" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "mail_drafts" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "mail_messages" DROP COLUMN "from_lookup";--> statement-breakpoint
ALTER TABLE "mail_outbox" DROP COLUMN "provider_thread_id";--> statement-breakpoint
ALTER TABLE "scheduling_preferences" DROP COLUMN "created_at";--> statement-breakpoint
ALTER TABLE "scheduling_preferences" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "todo_field" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "todo_field_value" DROP COLUMN "updated_by_user_id";--> statement-breakpoint
ALTER TABLE "todo_field_value" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "work_development" DROP COLUMN "linked_by_user_id";