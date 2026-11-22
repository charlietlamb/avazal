import { external } from "@avazal/fixtures/story";
import { prdFile } from "../prd";

export const bulkExportPrd = prdFile({
  slug: "bulk-export",
  request: "shopifyExport",
  alsoRequestedBy: ["nina", "marcus"],
  problem: `${external.ingrid.name} runs the data platform at Shopify and reconciles billing against their warehouse every night. Brindle's CSV download times out above a few million rows and Shopify generates about 400 million usage events and invoice lines a month. The team currently pages the API for six hours and still misses late-arriving events. ${external.marcus.name} wants revenue numbers in the warehouse by 6am so finance can close without a manual step.`,
  goals: [
    "Export every usage event and invoice line to the customer's S3 or GCS bucket on a schedule.",
    "Deliver incremental exports so each night only contains new and changed rows.",
    "Make exports resumable and idempotent so a failed run never produces duplicates.",
    "Support Parquet and newline-delimited JSON.",
  ],
  nonGoals: [
    "Direct warehouse connectors for Snowflake or BigQuery in this release.",
    "Streaming export. Nightly is enough for Shopify.",
    "Transforming or joining data before export.",
  ],
  stories: [
    `As ${external.ingrid.name}, I schedule a nightly export and find partitioned Parquet files in our bucket by 5am.`,
    "As a data engineer, I rerun yesterday's export and get byte-identical files.",
    "As a finance lead, I see the row count of each export and compare it to the invoice total.",
    "As a Brindle support engineer, I see why an export failed without reading customer data.",
  ],
  functional: [
    "Create export destinations with a role-based credential and a test write.",
    "Schedules support hourly, daily and on-demand runs with a high-water mark per dataset.",
    "Files are partitioned by date and dataset, with a manifest listing every file and row count.",
    "Late events are included in the next run with a revision field.",
    "Runs are resumable from the last completed partition.",
    "Failures raise a workspace alert and a webhook.",
  ],
  nonFunctional: [
    "Throughput of at least 25 million rows per minute per export.",
    "Exports never read from the primary database; they use the replica and the event store.",
    "Credentials are never persisted outside the secrets store.",
    "Memory is bounded regardless of dataset size.",
  ],
  metrics: [
    ["Shopify export delivered before 6am", "30 nights in a row"],
    ["Rows reconciled to invoices", "100%"],
    ["Duplicate rows across runs", "0"],
    ["API paging load from Shopify", "Down 90%"],
  ],
  rollout: [
    "Week 1: job runner and Parquet writer, tested at 400M rows in staging.",
    "Week 2: S3 destination, manifest and idempotent reruns.",
    "Week 3: Shopify dry runs into a test bucket, compare to their warehouse.",
    "Week 4: production schedule for Shopify, GCS destination for Figma and Notion.",
  ],
  openQuestions: [
    "Should the manifest include a checksum per file for their ingestion?",
    "Do we retain the raw event payload in exports or only normalised fields?",
    "What is the right default retention for failed partial files?",
  ],
});
