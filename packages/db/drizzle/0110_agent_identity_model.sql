CREATE TABLE "agent_threads" (
	"identity_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"root_message_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"spoke_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_threads_identity_id_conversation_id_root_message_id_pk" PRIMARY KEY("identity_id","conversation_id","root_message_id")
);
--> statement-breakpoint
CREATE TABLE "agent_wakes" (
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agent_wakes_conversation_id_message_id_pk" PRIMARY KEY("conversation_id","message_id")
);
--> statement-breakpoint
ALTER TABLE "agent_identities" ADD COLUMN "scope" text DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_identities" ADD COLUMN "fronts" jsonb DEFAULT '{"_tag":"Keys"}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_identities" ADD COLUMN "posting" jsonb DEFAULT '{"_tag":"SharedBot"}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_identities" ADD COLUMN "post_as_owner_fallback" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_bot_grants" ADD COLUMN "bot_user_id" text;--> statement-breakpoint
ALTER TABLE "agent_identities" ADD CONSTRAINT "agent_identities_id_org_key" UNIQUE("id","organization_id");--> statement-breakpoint
ALTER TABLE "agent_threads" ADD CONSTRAINT "agent_threads_identity_fk" FOREIGN KEY ("identity_id","organization_id") REFERENCES "public"."agent_identities"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_threads" ADD CONSTRAINT "agent_threads_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_wakes" ADD CONSTRAINT "agent_wakes_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_threads_root_idx" ON "agent_threads" USING btree ("conversation_id","root_message_id","spoke_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "agent_identities_connection_key" ON "agent_identities" USING btree ("organization_id",("fronts" ->> 'connectionId')) WHERE "agent_identities"."fronts" ->> '_tag' = 'Connection';--> statement-breakpoint
ALTER TABLE "agent_identities" ADD CONSTRAINT "agent_identities_scope_check" CHECK ("agent_identities"."scope" in ('personal', 'org'));