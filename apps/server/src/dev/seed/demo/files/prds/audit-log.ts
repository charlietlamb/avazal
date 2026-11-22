import { external } from "@avazal/fixtures/story";
import { prdFile } from "../prd";

export const auditLogPrd = prdFile({
  slug: "audit-log",
  request: "nvidiaAudit",
  alsoRequestedBy: ["olive"],
  problem: `${external.keiko.name} needs evidence for NVIDIA's SOX controls: who granted credits, who changed a rate card, who edited an invoice, and when. Brindle records these changes internally but exposes none of it. Finance operations under ${external.olive.name} currently screenshots the dashboard each quarter, which auditors reject. Other enterprise prospects have asked the same question in security reviews.`,
  goals: [
    "Record every state change to credits, rates, invoices and access as an immutable event.",
    "Expose the log through a queryable API and a workspace settings view.",
    "Let customers stream the log to their own SIEM or storage.",
    "Retain events for seven years on enterprise plans.",
  ],
  nonGoals: [
    "Recording read-only views of invoices or dashboards.",
    "Real-time anomaly detection on top of the log.",
    "Editing or redacting individual events.",
  ],
  stories: [
    "As an auditor, I filter by actor, resource and date range and export the result as CSV.",
    "As a finance lead, I see exactly who adjusted a credit balance and the reason they gave.",
    "As a security engineer, I stream events to our SIEM and alert on rate changes outside business hours.",
    "As a Brindle admin, I can prove a support action was approved by the customer.",
  ],
  functional: [
    "Each event stores actor, actor type, action, resource, before and after values, request id and timestamp.",
    "The API supports cursor pagination, filtering by actor, action, resource and time, and returns events in order.",
    "Events are written in the same transaction as the change they describe.",
    "A signed daily digest lets customers verify that no event was removed.",
    "Webhook and S3 delivery destinations are configurable per workspace.",
    "Workspace admins and designated auditors can read the log; nobody can write to it.",
  ],
  nonFunctional: [
    "Writes add under 5 ms to the originating request at p95.",
    "Queries over 90 days return in under 800 ms at p95.",
    "Storage is append-only with object lock on exports.",
    "The schema is versioned so older events stay readable.",
  ],
  metrics: [
    ["Audit evidence requests resolved without engineering", "100%"],
    [
      "Coverage of credit, rate and invoice mutations",
      "100% in integration tests",
    ],
    ["Query p95 over 90 days", "Under 800 ms"],
    ["Enterprise deals blocked on audit questions", "Zero"],
  ],
  rollout: [
    "Week 1: schema and write path behind a flag, backfill the last 12 months from existing change tables.",
    "Week 2: read API and settings view for the Brindle workspace.",
    "Week 3: NVIDIA review with Keiko against their control matrix.",
    "Week 4: SIEM streaming and general availability for enterprise plans.",
  ],
  openQuestions: [
    "Is a 12 month backfill enough for NVIDIA's first audit window?",
    "Do we expose IP address and user agent, or only actor identity?",
    "Which regional store holds events once data residency ships?",
  ],
});
