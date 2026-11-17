# AWS alerting and response

## Provision

Production uses App Runner in `us-east-2`, running as `AppRunnerAvazalInstanceRole`. Four SQS worker queue/DLQ pairs already exist in the provisioning script. Before this addition the repository provisioned no CloudTrail trail, SNS topic or alarms; live AWS state was not audited.

Preview monitoring only (no runtime, key-policy or queue changes):

```sh
MONITORING_ONLY=1 DRY_RUN=1 TASK_ROLE=AppRunnerAvazalInstanceRole TASK_ROLE_SERVICE=tasks.apprunner.amazonaws.com ALERT_EMAIL=oncall@example.com bash infra/server.sh
```

Remove `DRY_RUN=1` to apply. Confirm the SNS subscription from the email; an unconfirmed subscription cannot deliver alerts. With no email supplied, the topic and alarms still exist but an operator must attach a notification endpoint. Re-runs update named resources and do not duplicate confirmed or pending email subscriptions. Dry runs read AWS state and need credentials; new email subscriptions are only checked on apply. The monitoring-only path needs an existing tenant key and server service.

Full provisioning also ensures monitoring. Existing knobs (`AWS_REGION`, `APP`, `TASK_ROLE`, `DATA_KEY_ALIAS`, `DLQ`, `AI_DLQ`, `AI_BACKFILL_DLQ`, `OUTBOX_DLQ`, `DRY_RUN`, `AWS_ENDPOINT_URL`) apply. `SERVER_FRONTEND` defaults to `apprunner` for the App Runner task-role service, otherwise `alb`; override explicitly when needed. ALB mode covers target/server 5xx, not load-balancer-generated errors.

Additional overrides: `ALERT_TOPIC` (default `avazal-alerts`, create-or-reuse in the selected account/region), `ALERT_EMAIL`, `TRAIL_NAME` (`${APP}-kms-audit`), `TRAIL_BUCKET` (`${APP}-audit-${account}-${REGION}`), `TRAIL_LOG_GROUP` (`/aws/cloudtrail/${TRAIL_NAME}`), `TRAIL_ROLE` (`${APP}-cloudtrail`), `METRIC_NAMESPACE` (`Avazal/${APP}`). Use dedicated trail/bucket/role names: provisioning reconciles their policy, event selectors and logging destination and is not intended to take over an unrelated shared trail or bucket. IAM propagation can require a re-run immediately after first creating the delivery role.

The dedicated single-region trail records **all read and write management events, including KMS**, delivers to a private SSE-S3 bucket and a 365-day CloudWatch log group, and enables log-file validation. S3 audit objects are retained indefinitely. It does not modify any other trails. Additional copies of management events, log ingestion/storage, custom metrics and alarms may incur charges. Operators need CloudTrail, Logs, CloudWatch, SNS, S3 and IAM provisioning permissions including `iam:PassRole` for the trail delivery role.

## Alarms

All alarms publish alarm and recovery transitions to the SNS topic, use one evaluation period and treat missing data as non-breaching. Names start with `${APP}-`.

| Suffix | Signal | Threshold / period |
| --- | --- | --- |
| `kms-key-change` | Tenant-key CloudTrail DisableKey, ScheduleKeyDeletion or PutKeyPolicy, including failed attempts | Sum >= 1 / 5 minutes |
| `kms-unexpected-decrypt` | Tenant-key Decrypt outside the configured server IAM role (including human/direct and other assumed-role principals) | Sum >= 1 / 5 minutes |
| `kms-decrypt-failures` | Tenant-key Decrypt events with any errorCode | Sum >= 5 / 5 minutes |
| `kms-access-denied` | Tenant-key KMS AccessDenied or AccessDeniedException | Sum >= 1 / 5 minutes |
| `server-5xx` | App Runner 5xxStatusResponses / Requests, or ALB HTTPCode_Target_5XX_Count / RequestCount, percent | > 2% over one 5-minute window |
| `<DLQ>-depth` (four alarms) | AWS/SQS ApproximateNumberOfMessagesVisible, QueueName dimension | Maximum >= 1 / 1 minute |

KMS events match the tenant key's resource ARN or request key ARN/ID/configured alias. Failed requests that CloudTrail cannot associate with that key are not attributed. The role exclusion uses session issuer ARN, not session name. Health checks by the server role do not count as unexpected decrypts. CloudTrail delivery is delayed; these are not synchronous prevention controls. Idle/missing metrics are not availability checks. `/healthz/deep` probing, authentication spikes and Axiom monitors remain separate planned work.

## Respond and verify

1. **Key change / unexpected decrypt / denied:** inspect CloudTrail identity, source IP, errorCode, key ARN and encryption context; correlate with an approved change. Follow `encryption-keys.md` for break-glass recovery. Do not disable or delete the production key to test alarms.
2. **5xx:** inspect App Runner logs, recent deployments and `/healthz/deep`; follow `deploy-server.md` for a rollback if the deployment caused the errors.
3. **DLQ:** inspect worker errors and redrive policy; diagnose and fix before redriving. Do not purge messages as an alert fix. Visible depth excludes messages temporarily in flight.
4. After applying, check `cloudtrail get-trail-status`, log delivery and alarm dimensions against the deployed service ID. Send a test SNS notification and verify receipt. Use CloudWatch Logs `test-metric-filter` with synthetic CloudTrail JSON to check match/non-match cases, then test notifications with `cloudwatch set-alarm-state` on an agreed alarm (it returns to metric evaluation afterward). Record evidence and any incident actions. No production resources were applied or notification delivery verified as part of the code change.

Local checks: `bash -n infra/server.sh infra/server-alarms.sh infra/server-alarms.test.sh`, `bash infra/server-alarms.test.sh`, and `shellcheck -x infra/server.sh infra/server-alarms.sh infra/server-alarms.test.sh` when installed.
