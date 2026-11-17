ALTER TABLE "document_revisions" DROP CONSTRAINT "document_revisions_actor_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "document_revisions" ALTER COLUMN "actor_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "document_revisions" ADD CONSTRAINT "document_revisions_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;