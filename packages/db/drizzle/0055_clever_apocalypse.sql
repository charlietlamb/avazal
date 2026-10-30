CREATE TABLE "chat_bot_grants" (
	"workspace_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"installer_account_id" text NOT NULL,
	"auth_account_id" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_bot_grants_auth_account_key" UNIQUE("auth_account_id")
);
--> statement-breakpoint
CREATE TABLE "chat_operation" (
	"account_id" text NOT NULL,
	"operation_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"record" "bytea" NOT NULL,
	CONSTRAINT "chat_operation_account_id_operation_id_pk" PRIMARY KEY("account_id","operation_id")
);
--> statement-breakpoint
ALTER TABLE "chat_bot_grants" ADD CONSTRAINT "chat_bot_grants_auth_account_id_account_id_fk" FOREIGN KEY ("auth_account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_bot_grants" ADD CONSTRAINT "chat_bot_grants_workspace_fk" FOREIGN KEY ("workspace_id","organization_id") REFERENCES "public"."chat_workspaces"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_bot_grants" ADD CONSTRAINT "chat_bot_grants_installer_fk" FOREIGN KEY ("installer_account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_operation" ADD CONSTRAINT "chat_operation_account_fk" FOREIGN KEY ("account_id","organization_id") REFERENCES "public"."chat_accounts"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_operation_account_created_idx" ON "chat_operation" USING btree ("account_id","created_at");