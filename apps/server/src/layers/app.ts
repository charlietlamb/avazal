import { AgentAccessLive } from "@avazal/auth/agents/agent-access";
import { OrganizationSettingsLive } from "@avazal/auth/organizations/organization-settings";
import { AutumnBillingLive } from "@avazal/billing/services/autumn-billing";
import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { GooglePostmasterLive } from "@avazal/deliverability/services/postmaster/google-postmaster";
import { PostmasterConfigLive } from "@avazal/deliverability/services/postmaster/postmaster-config";
import { RampConfigLive } from "@avazal/deliverability/services/sending/ramp-config";
import { GoogleWebRiskLive } from "@avazal/deliverability/services/web-risk/google-web-risk";
import { WebRiskConfigLive } from "@avazal/deliverability/services/web-risk/web-risk-config";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { Layer } from "effect";
import { RunSlackLive } from "@/agents/run-slack";
import { KeyLifecycleLive } from "@/keys/repositories/key-lifecycle-live";
import { ServerConfigLive } from "../config";
import { AgentsLive } from "./agents";
import { AiLive } from "./ai";
import { SendChecksLive } from "./deliverability";
import { FeaturesLive } from "./features";
import { InfrastructureLive } from "./infrastructure";
import { MailProviderLive } from "./mail";

const DeliverabilityAdaptersLive = Layer.mergeAll(
  GoogleWebRiskLive.pipe(Layer.provide(WebRiskConfigLive)),
  RampConfigLive
);

export const AppLive = Layer.mergeAll(
  ServerConfigLive,
  OrganizationSettingsLive,
  KeyLifecycleLive,
  FeaturesLive.pipe(
    Layer.provide(DocumentContentStoreLive),
    Layer.provideMerge(AiLive),
    Layer.provideMerge(
      SendChecksLive.pipe(Layer.provide(DeliverabilityAdaptersLive))
    ),
    Layer.provideMerge(
      GooglePostmasterLive.pipe(Layer.provide(PostmasterConfigLive))
    ),
    Layer.provideMerge(AgentAccessLive),
    Layer.provideMerge(AgentsLive),
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive))),
    (features) => RunSlackLive.pipe(Layer.provideMerge(features))
  )
).pipe(Layer.provideMerge(InfrastructureLive));
