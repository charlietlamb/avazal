import { AuthConfigLive } from "@avazal/auth/config";
import { OrganizationBrandLive } from "@avazal/auth/organizations/organization-brand";
import { CalendarConfigLive } from "@avazal/calendar/services/calendar-config";
import { DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { GmailConfigLive } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/transport/quota";
import { JobQueueLive } from "@avazal/jobs";
import { SqsClientLive } from "@avazal/jobs/sqs-client";
import { LinearConfigLive } from "@avazal/linear/linear-config";
import { SlackConfigLive } from "@avazal/slack/config";
import { FetchHttpClient } from "@effect/platform";
import { Layer } from "effect";
import { OrganizationDeletionLive } from "@/keys/repositories/organization-deletion-live";
import { PushVerifierLive } from "../adapters/push-verifier";
import { DevSandboxLive } from "../dev/dev-sandbox";
import { DueWakesLive } from "../worker/due-wakes";

const DataLive = WorkspaceCryptoLive.pipe(
  Layer.provideMerge(DatabaseLive.pipe(Layer.provideMerge(DatabaseConfigLive)))
);

const BaseInfrastructureLive = Layer.mergeAll(
  DataLive,
  OrganizationDeletionLive.pipe(Layer.provide(DataLive)),
  EmailLive.pipe(Layer.provide(EmailConfigLive)),
  AuthConfigLive,
  GmailConfigLive,
  LinearConfigLive,
  CalendarConfigLive,
  GmailQuotaLive,
  FetchHttpClient.layer,
  JobQueueLive,
  PushVerifierLive,
  DevSandboxLive,
  SlackConfigLive,
  DueWakesLive
).pipe(Layer.provideMerge(SqsClientLive));

export const InfrastructureLive = OrganizationBrandLive.pipe(
  Layer.provideMerge(BaseInfrastructureLive)
);
