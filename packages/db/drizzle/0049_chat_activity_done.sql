CREATE TABLE "chat_activity_done" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"done_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_activity_done_account_id_conversation_id_message_id_pk" PRIMARY KEY("account_id","conversation_id","message_id")
);
--> statement-breakpoint
ALTER TABLE "chat_activity_done" ADD CONSTRAINT "chat_activity_done_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_activity_done" ADD CONSTRAINT "chat_activity_done_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_activity_done_account_idx" ON "chat_activity_done" USING btree ("account_id","done_at" DESC NULLS LAST);