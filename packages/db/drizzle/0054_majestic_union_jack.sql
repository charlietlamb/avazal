CREATE TABLE "chat_scheduled_metadata" (
	"account_id" text NOT NULL,
	"scheduled_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"send_at" timestamp with time zone NOT NULL,
	"request" "bytea" NOT NULL,
	CONSTRAINT "chat_scheduled_metadata_account_id_scheduled_id_pk" PRIMARY KEY("account_id","scheduled_id")
);
--> statement-breakpoint
ALTER TABLE "chat_scheduled_metadata" ADD CONSTRAINT "chat_scheduled_metadata_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_scheduled_metadata" ADD CONSTRAINT "chat_scheduled_metadata_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;