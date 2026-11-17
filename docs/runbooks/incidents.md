# Incident response runbook

Owner: Charlie. Covers security, availability and data integrity incidents across the API, web/desktop clients, workers, Postgres, S3, KMS and provider integrations (SOC 2 CC7.3–7.5). Suspected compromise counts; do not wait for proof to declare.

## Declare and assign

| Severity | Examples | Response |
|---|---|---|
| SEV1 | Cross-tenant data exposure; active token abuse; KMS deletion scheduled; widespread data loss; `api.avazal.com` unavailable for all customers | Contact Charlie immediately; continuous response until contained and recovery agreed. |
| SEV2 | KMS disabled or policy broken with partial service impact; leaked token without known abuse; growing DLQ backlog; one tenant unable to sync | Contact Charlie promptly; investigate and contain, escalate if exposure or impact grows. |
| SEV3 | Isolated failed job, short dependency interruption, suspicious rejected request with no evidence of access | Record and triage in the working day; escalate if repeated or scope is uncertain. |

| Role | Responsibility | Default |
|---|---|---|
| Incident lead | Assign severity, approve containment, maintain timeline, decide recovery and closure | Charlie |
| Technical responder | Preserve evidence, investigate, execute and record changes | Charlie or named delegate |
| Communications owner | Customer/provider notices, update schedule, legal coordination | Charlie or named delegate |

One person may hold all roles; record names and a backup contact when declaring. Org: Charlie must confirm contact routes, out-of-hours cover, legal contact and customer communication channel. No staffed on-call rota or status page is verified. Until assigned, escalate directly to Charlie through an existing trusted team channel, not a possibly compromised account.

## Detection: current versus planned

| Source | What exists in code | Operator action |
|---|---|---|
| Health | App Runner uses `/healthz` (no dependency checks). Deploy polls `/healthz/deep` (database and KMS round trip, revision, one-minute cache). | Manually check `curl -fsS https://api.avazal.com/healthz/deep`; a green check does not prove tenant isolation or queue health. Continuous deep-health alerting is planned. |
| Logs/traces | Server logs; `ObservabilityLive` exports redacted OTLP logs/traces only with `AXIOM_TOKEN`, otherwise performance tracer fallback. `infra/server.sh` configures ECS logs with 30-day retention on creation. | Inspect App Runner application logs in CloudWatch and Axiom if configured. Live export, App Runner retention and access are not verified here. |
| Queues | SQS queues and DLQs provisioned by `infra/server.sh` | Inspect depth and oldest message age manually; DLQ notification is planned. |
| Security reports | Customer/provider/team reports | Preserve the original report, acknowledge, assess affected organizations and time range. |
| A7 alarms | `docs/plans/soc2-remediation.md` A7 is planned, not implemented by `infra/server.sh` | Do not assume SNS, CloudTrail delivery, Axiom monitors or paging works. Org: provision and test delivery, record recipient and test evidence. |

## Respond

1. **Declare.** Create a restricted incident record with UTC detection/declaration times, severity, reporter, roles, affected tenants/services, known facts versus hypotheses, next update time and evidence location. Preserve logs before changing anything. SEV1 updates: proposed every 30 minutes; SEV2: proposed hourly; Charlie confirms cadence.
2. **Contain.** Choose the smallest reversible measure that stops harm. Record commands, revision/config before and after, operator and UTC time. Do not destroy keys or purge queues to hide symptoms.
   - Bad release: `SKIP_BUILD=1 SKIP_MIGRATE=1 REVISION=<previous sha> bash infra/deploy-server.sh`. Follow [deploy rollback](deploy-server.md#rollback); migrations are not reversed. The deploy script re-enables workers, so re-evaluate containment afterwards.
   - Worker corruption or repeated harmful jobs: in App Runner configuration set `WORKER_ENABLED=false`, preserving other variables and secret references, apply and wait for rollout. This stops the main queue workers/local schedules, not HTTP writes, the document worker or agent run watcher. Set `DOCUMENT_WORKER_ENABLED=false` for document loops; if necessary isolate/pause the service through the AWS console with incident-lead approval. Record availability impact and how to undo it.
   - Leaked API/provider token: revoke it at the issuing service or existing application key controls; terminate affected sessions and reconnect integrations as appropriate. Rotate replacement secrets in Secrets Manager (`avazal/server/core/`) and matching Infisical environment; redeploy/restart consumers and verify the old credential fails. Do not paste secret values into commands saved in the timeline. Scope-key rotation does not revoke OAuth/API tokens.
   - Suspected scope-key exposure: after closing the access path, `bun run --cwd apps/server keys:rotate <scope>` using approved server database, KMS and queue settings. See [rotation](encryption-keys.md#rotation): re-sealing is asynchronous, requires workers, and old organization keys remain for attachments. It is not immediate containment.
   - KMS disable/deletion/policy issue: use the [key recovery table](encryption-keys.md#key-loss-and-recovery), MFA break-glass role and CloudTrail evidence. Cancel pending deletion before enabling; never schedule deletion during response. Restart the fleet if cached keys must be evicted immediately.
3. **Investigate and eradicate.** Establish first/last exposure and affected tenant ids from logs and access records. Check IAM, secret access, deployments and provider activity; distinguish expected responders (including restore drills) from attacker access. Patch or revert the entry point, revoke compromised access, rotate affected secrets, review persistence and permissions. Keep evidence of both successful and rejected access.
4. **Recover.** Validate the corrected revision and `/healthz/deep`, then tenant-scoped reads, authorization boundaries and affected sync/send paths using approved test accounts. Use [backups](backups.md) if data needs restoring; no production restore without incident-lead approval and deletion/legal review. Re-enable workers deliberately, monitor queues and failures, and replay only understood, safe jobs. Confirm old credentials no longer work. Record residual risk and customer impact before closing.
5. **Review.** Within five working days (proposed), record the post-mortem, assign corrective actions with owners/dates, and verify they close. Charlie approves closure; do not close merely because the alert stopped.

## Alert response (planned A7)

These are response instructions, not evidence that alarms exist. Use them for manual observations too.

| Signal | First checks and response |
|---|---|
| App Runner 5xx >2% for 5 minutes | Check route errors, revision and recent deploy, database/KMS dependency status. Roll back a causal release; declare SEV1 for broad outage. |
| `/healthz/deep` failure | Compare shallow health; inspect database connectivity and KMS error tags, wait beyond the one-minute cache before judging recovery. Use key recovery table for disabled/pending keys. |
| Any message in any DLQ | Capture queue name, depth, age, job ids and failure tags without exporting payloads. Check worker/dependency failures; stop harmful processing. Fix cause before controlled redrive; never purge as remediation. |
| KMS `Decrypt` by non-server principal | Verify principal, scope and approved maintenance/drill window. Unexplained decrypt is suspected compromise: revoke access, assess data exposure and preserve CloudTrail events. |
| KMS `DisableKey`, `ScheduleKeyDeletion`, `PutKeyPolicy` | Page Charlie immediately; verify actor and change approval, cancel deletion/enable or repair policy using key recovery table. Preserve event and policy before changing. |
| `agent request rejected` spike | Review source, identity/key ids, route and rejection reason. Distinguish attack from broken client; revoke abused keys, restrict source access as appropriate, check for successful unauthorized requests. |
| `SignInFailed` spike | Check affected accounts and sources, provider outage versus credential attack. Protect affected accounts, revoke compromised sessions, review successful sign-ins and contact owners. Do not log credentials. |
| Axiom route-error/job-failure monitor | Correlate revision, dependency and queue failures; follow 5xx/DLQ procedure. Monitor thresholds and delivery still need provisioning. |

The encryption runbook also proposes alias/policy changes, decrypt failures and data-key generation spikes; investigate unexpected changes through the same KMS path. None is verified as a live alarm.

## Notification and evidence

Charlie owns breach assessment with legal. Start the clock at awareness, document the decision even if no notice is required, and do not delay containment while waiting for certainty. Proposed legal guidance below needs Charlie/legal confirmation against contracts, jurisdiction and current law:

- Notify affected customers without undue delay with known impact, data categories/time range, containment, actions they should take, contact and next update; distinguish facts from estimates and follow up as scope changes.
- Where Avazal is controller, assess GDPR supervisory-authority notification within 72 hours of awareness unless the breach is unlikely to risk individuals' rights; document reasons for delay. Assess affected-person notification without undue delay where high risk applies.
- Where Avazal is processor, notify the customer/controller without undue delay and assist its assessment; do not substitute a controller's 72-hour window for prompt customer notice.
- If Slack/Google tokens or data are involved, revoke compromised grants and assess provider security notices under the applicable platform terms; record provider case ids, contact time and required follow-up. Do not assume customer notice replaces provider notice.

Keep UTC timeline, original alerts/reports, CloudWatch/Axiom/CloudTrail exports where available, relevant audit records, affected ids/counts, deployment SHAs, configuration/policy diffs, command outcomes, notification copies and approvals. Store in restricted incident evidence storage with access recorded; redact tokens and message contents from the working record. Org: Charlie/legal must set retention and legal-hold rules before routine deletion; preserve originals with integrity hashes and collection metadata. Do not put raw customer data or secrets in public issues/PRs.

## Post-mortem template

- Incident id, severity, lead, responders, UTC start/detection/containment/recovery/end.
- Customer impact, organizations/data categories, duration, exposure assessment and notification decisions/times.
- Timeline with evidence links; root cause versus contributing factors and unknowns.
- Detection/response/recovery: what worked, what failed, measured recovery/data loss.
- Corrective actions: owner, due date, verification evidence; Charlie closure approval/date.

## Incident log

| Incident | Detected (UTC) | Severity | Lead | Impact | Contained/recovered (UTC) | Restricted record | Review/actions |
|---|---|---|---|---|---|---|---|

## Tabletop (annual)

Charlie runs at least one annual tabletop and one after a material response-plan change. Exercise a tenant-data exposure or leaked token plus a KMS/restore failure; walk declaration, evidence, containment, notification clock, recovery and handoff. Record gaps as owned actions. No exercise has been recorded yet.

| Date | Scenario | Participants/roles | Detection-to-declaration | Notification/recovery decisions | Gaps/actions | Evidence |
|---|---|---|---|---|---|---|
