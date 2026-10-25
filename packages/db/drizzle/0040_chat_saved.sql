CREATE TABLE "chat_drafts" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"thread_root_id" text DEFAULT '' NOT NULL,
	"organization_id" text NOT NULL,
	"content" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_drafts_account_id_conversation_id_thread_root_id_pk" PRIMARY KEY("account_id","conversation_id","thread_root_id")
);
--> statement-breakpoint
CREATE TABLE "chat_later" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"state" text NOT NULL,
	"remind_at" timestamp with time zone,
	"saved_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_later_account_id_conversation_id_message_id_pk" PRIMARY KEY("account_id","conversation_id","message_id"),
	CONSTRAINT "chat_later_state_check" CHECK ("chat_later"."state" in ('in_progress', 'archived', 'completed'))
);
--> statement-breakpoint
CREATE TABLE "chat_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"preferences" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat_drafts" ADD CONSTRAINT "chat_drafts_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_drafts" ADD CONSTRAINT "chat_drafts_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_later" ADD CONSTRAINT "chat_later_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_later" ADD CONSTRAINT "chat_later_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_preferences" ADD CONSTRAINT "chat_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_later_account_state_idx" ON "chat_later" USING btree ("account_id","state","saved_at" DESC NULLS LAST);