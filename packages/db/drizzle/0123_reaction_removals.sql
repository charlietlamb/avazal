CREATE TABLE "chat_reaction_removals" (
	"conversation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"emoji" text NOT NULL,
	"member_external_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"removed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_reaction_removals_conversation_id_message_id_emoji_member_external_id_pk" PRIMARY KEY("conversation_id","message_id","emoji","member_external_id")
);
--> statement-breakpoint
ALTER TABLE "chat_reaction_removals" ADD CONSTRAINT "chat_reaction_removals_message_fk" FOREIGN KEY ("conversation_id","message_id") REFERENCES "public"."chat_messages"("conversation_id","external_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reaction_removals" ADD CONSTRAINT "chat_reaction_removals_conversation_fk" FOREIGN KEY ("conversation_id","organization_id") REFERENCES "public"."chat_conversations"("id","organization_id") ON DELETE cascade ON UPDATE no action;