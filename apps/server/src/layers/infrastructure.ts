import { AuthConfigLive } from "@avazal/auth/config";
import { OrganizationBrandLive } from "@avazal/auth/organization-brand";
import { OrganizationSeeder } from "@avazal/auth/organization-seeder";
import { CalendarConfigLive } from "@avazal/calendar/google-calendar";
import { PeopleConfigLive } from "@avazal/contacts/google-people";
import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { SystemDnsResolverLive } from "@avazal/deliverability/system-dns-resolver";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { GmailConfigLive } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/quota";
import { JobQueueConfigLive, JobQueueSqs, SqsClientLive } from "@avazal/jobs";
import { OrganizationDeletionLive } from "@avazal/keys/organization-keys";
import { SlackConfigLive } from "@avazal/slack/config";
import { FetchHttpClient } from "@effect/platform";
import { Layer } from "effect";
import { DevSandboxLive } from "../dev/dev-sandbox";
import { PushVerifierLive } from "../routes/webhooks/push-verifier";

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
  PeopleConfigLive,
  GmailQuotaLive,
  FetchHttpClient.layer,
  JobQueueSqs.pipe(Layer.provide(JobQueueConfigLive)),
  Layer.succeed(OrganizationSeeder, { seed: async () => undefined }),
  PushVerifierLive,
  DevSandboxLive,
  SlackConfigLive
).pipe(Layer.provideMerge(SqsClientLive));

export const InfrastructureLive = OrganizationBrandLive.pipe(
  Layer.provideMerge(BaseInfrastructureLive)
);
