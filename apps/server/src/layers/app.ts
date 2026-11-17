import { AgentAccessLive } from "@avazal/auth/agents/agent-access";
import { OrganizationSettingsLive } from "@avazal/auth/organizations/organization-settings";
import { AutumnBillingLive } from "@avazal/billing/services/autumn-billing";
import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { AttachmentStoreLive } from "@avazal/mail/services/attachments/s3-attachment-store";
import { Layer } from "effect";
import { KeyLifecycleLive } from "@/keys/repositories/key-lifecycle-live";
import { ServerConfigLive } from "../config";
import { OrganizationRemovalLive } from "../organizations/organization-removal";
import { AgentsLive, withRunControl } from "./agents";
import { AiLive } from "./ai";
import { FeaturesLive } from "./features";
import { InfrastructureLive } from "./infrastructure";
import { MailProviderLive } from "./mail";

export const AppLive = Layer.mergeAll(
  ServerConfigLive,
  OrganizationSettingsLive,
  OrganizationRemovalLive.pipe(
    Layer.provide(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive)))
  ),
  KeyLifecycleLive.pipe(
    Layer.provide(DocumentContentStoreLive),
    Layer.provide(AttachmentStoreLive)
  ),
  FeaturesLive.pipe(
    Layer.provide(DocumentContentStoreLive),
    Layer.provideMerge(AiLive),
    Layer.provideMerge(AgentAccessLive),
    Layer.provideMerge(AgentsLive),
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive))),
    withRunControl
  )
).pipe(Layer.provideMerge(InfrastructureLive));
