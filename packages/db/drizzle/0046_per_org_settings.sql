ALTER TABLE "ai_settings" DROP CONSTRAINT "ai_settings_pkey";--> statement-breakpoint
ALTER TABLE "chat_preferences" DROP CONSTRAINT "chat_preferences_pkey";--> statement-breakpoint
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_user_id_organization_id_pk" PRIMARY KEY("user_id","organization_id");--> statement-breakpoint
ALTER TABLE "chat_preferences" ADD CONSTRAINT "chat_preferences_user_id_organization_id_pk" PRIMARY KEY("user_id","organization_id");
