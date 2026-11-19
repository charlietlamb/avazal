ALTER TABLE "github_delivery" ADD COLUMN "reconciled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "github_delivery" ADD COLUMN "due_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "github_delivery" ADD COLUMN "fence" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "github_delivery_due_idx" ON "github_delivery" USING btree ("reconciled_at","due_at");