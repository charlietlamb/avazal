CREATE TABLE "work_document" (
	"organization_id" text NOT NULL,
	"work_item_id" uuid NOT NULL,
	"document_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	CONSTRAINT "work_document_work_item_id_document_id_pk" PRIMARY KEY("work_item_id","document_id")
);
--> statement-breakpoint
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_tenant_unique" UNIQUE("id","organization_id");--> statement-breakpoint
ALTER TABLE "work_document" ADD CONSTRAINT "work_document_item_tenant_fk" FOREIGN KEY ("work_item_id","organization_id") REFERENCES "public"."work_item"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_document" ADD CONSTRAINT "work_document_document_tenant_fk" FOREIGN KEY ("document_id","organization_id") REFERENCES "public"."file_nodes"("id","organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_document_backlinks_idx" ON "work_document" USING btree ("organization_id","document_id");