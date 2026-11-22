import { COMPANIES, COMPANY, external, team } from "@avazal/fixtures/story";
import { prLink } from "./shared";
import type { DemoFolder } from "./types";

export const engineeringFolder: DemoFolder = {
  name: "Engineering",
  files: [
    {
      name: "Spec: usage event pipeline",
      markdown: `# Spec: usage event pipeline

**Owner:** ${team.tom.name}. **Reviewers:** ${team.daniel.name}.

## Purpose

Every metered event enters ${COMPANY.name} through one pipeline that deduplicates, rates, and updates balances. Alerts, invoices, exports and the audit log all read from it.

## Flow

1. Ingest accepts an event with an idempotency key and a customer reference.
2. Events are appended to a partitioned log, keyed by workspace.
3. The rating stage converts events to credits using the rate card in force at the event time.
4. The balance stage updates the workspace balance in a single transaction and emits a balance change.
5. Evaluators for spend alerts and cost-centre thresholds consume balance changes.

## Guarantees

- At-least-once processing, with idempotency to make effects exactly-once.
- Per-workspace ordering.
- Late events accepted up to 72 hours and marked with a revision.

## Capacity

Peak ingest of 20,000 events per second, with ${COMPANIES.shopify.name} responsible for about half. Partitions scale by workspace hash; hot workspaces get a dedicated partition.

## Failure handling

Poison events go to a dead-letter queue with the error and payload hash. A replay tool reprocesses a time range for a workspace without double-counting.

## Related work

- Real-time spend alerts for ${COMPANIES.openai.name} consume balance changes.
- EU residency runs a pipeline per region: ${prLink("residency")}.
`,
    },
    {
      name: "Spec: SCIM API",
      markdown: `# Spec: SCIM API

**Owner:** ${team.daniel.name}. Implementation: ${prLink("scim")}.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /scim/v2/Users | List and filter by userName |
| POST | /scim/v2/Users | Create a user |
| PATCH | /scim/v2/Users/{id} | Update or deactivate |
| DELETE | /scim/v2/Users/{id} | Remove a user |
| GET | /scim/v2/Groups | List groups |
| PATCH | /scim/v2/Groups/{id} | Add or remove members |

## Authentication

Bearer tokens scoped to one workspace, shown once, expiring after 90 days. Rotation creates a new token and keeps the old one valid for 24 hours.

## Behaviour

- Deactivation suspends the user and revokes sessions and API tokens issued to them.
- Group membership maps to roles through workspace settings.
- PATCH follows RFC 7644 operations. Unknown attributes are ignored and logged.
- Errors use the SCIM error schema with a stable \`scimType\`.

## Testing

${external.keiko.name} at ${COMPANIES.nvidia.name} runs the Okta integration suite against staging. We also run the same suite in CI against a local Okta mock.
`,
    },
    {
      name: "Spec: export job design",
      markdown: `# Spec: export job design

**Owner:** ${team.daniel.name}. Implementation: ${prLink("bulkExport")}.

## Requirements

Nightly export of about 400 million rows for ${COMPANIES.shopify.name}, delivered as partitioned Parquet to S3 before 6am.

## Design

- A scheduler creates a run per export with a high-water mark.
- A run is split into partitions by date and dataset. Each partition is an idempotent task.
- Workers read from the replica and the event store, stream into a Parquet writer and upload in multipart chunks.
- On success the worker writes a manifest listing files, row counts and checksums.
- Re-running a partition overwrites the same object keys, so output is stable.

## Resumability

State is kept per partition: pending, running, uploaded, committed. A crashed run resumes with the first partition that is not committed.

## Limits

Memory is bounded by row group size. Concurrency per export is capped so the replica is never saturated.

## Failure modes

- Bucket permission denied: fail fast and alert the workspace.
- Partial upload: abort the multipart upload and retry the partition.
- Source lag: wait up to 15 minutes, then export what is available and mark the run partial.
`,
    },
    {
      name: "Postmortem: delayed invoices",
      markdown: `# Postmortem: delayed invoices

**Severity:** 2. **Author:** ${team.tom.name}. **Reviewers:** ${team.daniel.name}, ${team.sarah.name}.

## Summary

A migration to the new rating stage left a consumer group behind. Usage events for six customers sat unprocessed for nine hours, which delayed invoice generation and balance updates. No data was lost.

## Impact

- Six customers saw stale balances for up to nine hours.
- Invoices for two of them were generated late. ${COMPANIES.figma.name} and ${COMPANIES.airbnb.name} were notified.
- Spend alerts did not fire during the window.

## Timeline

1. The rating stage deployed and a consumer group was renamed.
2. Lag alerts fired, but routed to a channel nobody watched.
3. ${team.sarah.name} noticed the stale balance in a customer thread and paged engineering.
4. ${team.daniel.name} restored the consumer group and processing caught up in forty minutes.

## Root cause

The consumer group rename left the old group's offsets orphaned. The deploy checklist did not cover consumer groups.

## What went well

Replay was safe because events are idempotent. Customer communication went out within an hour of discovery.

## Action items

- ${team.tom.name}: route lag alerts to the incident channel and page on-call.
- ${team.daniel.name}: add a consumer group check to the deploy checklist.
- ${team.sarah.name}: write a customer-facing incident template.
`,
    },
  ],
};
