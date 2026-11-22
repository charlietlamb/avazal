import { external } from "@avazal/fixtures/story";
import { prdFile } from "../prd";

export const dataResidencyPrd = prdFile({
  slug: "data-residency",
  request: "appleResidency",
  alsoRequestedBy: ["victor", "helena"],
  problem: `Apple's services infrastructure team, led by ${external.helena.name}, runs EU workloads that must keep customer-attributable data in the EU. Brindle stores usage events and invoices in a single US region. ${external.nathan.name} cannot sign off the supplier security review until events and invoices for EU workloads stay in the EU and Apple receives a written attestation. ${external.victor.name} will not move procurement forward until that sign-off lands.`,
  goals: [
    "Pin a workspace's usage events, invoices and exports to the EU region.",
    "Keep all processing for pinned workspaces, including aggregation and PDF rendering, inside the region.",
    "Provide a residency attestation customers can hand to their auditors.",
    "Let a workspace mix regions by project, so only EU workloads are pinned.",
  ],
  nonGoals: [
    "Regions outside the EU and US in this release.",
    "Residency for Brindle's own support tooling and analytics.",
    "Automatic migration of historic events between regions.",
  ],
  stories: [
    `As ${external.nathan.name}, I confirm that no EU event leaves the region and show the evidence to our privacy counsel.`,
    "As a platform engineer, I tag a project as EU and every ingest request is routed to the EU store.",
    "As a finance approver, I download an invoice rendered entirely in the EU.",
    "As a Brindle admin, I see which region each workspace uses and refuse cross-region reads.",
  ],
  functional: [
    "Each project has a region setting, immutable once events exist unless an admin starts a migration.",
    "The ingest API routes by region using the workspace's regional endpoint.",
    "Aggregation, invoice generation and PDF rendering run in the pinned region.",
    "Cross-region reads are rejected and logged to the audit log.",
    "A downloadable attestation lists the region, storage providers and sub-processors.",
    "Exports honour the region of their source data.",
  ],
  nonFunctional: [
    "EU ingest p95 under 120 ms from Frankfurt and Dublin.",
    "Regional failover stays inside the EU.",
    "Encryption keys are regional and managed per workspace.",
    "Documented in the sub-processor list before launch.",
  ],
  metrics: [
    ["Apple supplier review", "Approved with no residency findings"],
    ["EU events stored outside the EU", "0"],
    ["Added ingest latency for pinned projects", "Under 15 ms"],
    ["Enterprise deals asking for residency", "Four signed in two quarters"],
  ],
  rollout: [
    "Week 1: EU storage and ingest endpoint in staging, regional keys.",
    "Week 2: regional invoice rendering and export routing.",
    "Week 3: shadow traffic from Apple's test project, verify with Nathan.",
    "Week 4: attestation document reviewed by counsel, then general availability.",
    "Week 5: migrate the first customer's historic events as a paid service.",
  ],
  openQuestions: [
    "Do we need a UK region for the Q1 prospects, or can they use the EU?",
    "How do we treat events whose workload moves region mid-period?",
    "Does the attestation need an external auditor's signature?",
  ],
});
