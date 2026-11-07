import { AuthConfigLive } from "@avazal/auth/config";
import { OrganizationBrandLive } from "@avazal/auth/organizations/organization-brand";
import { CalendarConfigLive } from "@avazal/calendar/services/calendar-config";
import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { SystemDnsResolverLive } from "@avazal/deliverability/services/dns/system-dns-resolver";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { GmailConfigLive } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/transport/quota";
import { JobQueueLive } from "@avazal/jobs";
import { SqsClientLive } from "@avazal/jobs/sqs-client";
import { SlackConfigLive } from "@avazal/slack/config";
import { FetchHttpClient } from "@effect/platform";
import { Layer } from "effect";
import { OrganizationDeletionLive } from "@/keys/repositories/organization-deletion-live";
import { PushVerifierLive } from "../adapters/push-verifier";
import { DevSandboxLive } from "../dev/dev-sandbox";

const DataLive = CryptoLive.pipe(
  Layer.provideMerge(DatabaseLive.pipe(Layer.provideMerge(DatabaseConfigLive)))
);

const BaseInfrastructureLive = Layer.mergeAll(
  SystemDnsResolverLive,
  DataLive,
  OrganizationDeletionLive.pipe(Layer.provide(DataLive)),
  EmailLive.pipe(Layer.provide(EmailConfigLive)),
  AuthConfigLive,
  GmailConfigLive,
  CalendarConfigLive,
  GmailQuotaLive,
  FetchHttpClient.layer,
  JobQueueLive,
  PushVerifierLive,
  DevSandboxLive,
  SlackConfigLive
).pipe(Layer.provideMerge(SqsClientLive));

export const InfrastructureLive = OrganizationBrandLive.pipe(
  Layer.provideMerge(BaseInfrastructureLive)
);
