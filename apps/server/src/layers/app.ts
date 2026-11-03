import { OrganizationSettingsLive } from "@avazal/auth/organization-settings";
import { AutumnBillingLive } from "@avazal/billing/autumn-billing";
import { AutumnConfigLive } from "@avazal/billing/autumn-config";
import { GooglePostmasterLive } from "@avazal/deliverability/google-postmaster";
import { GoogleWebRiskLive } from "@avazal/deliverability/google-web-risk";
import { PostmasterConfigLive } from "@avazal/deliverability/postmaster-config";
import { RampConfigLive } from "@avazal/deliverability/ramp-config";
import { WebRiskConfigLive } from "@avazal/deliverability/web-risk-config";
import { DocumentContentStoreLive } from "@avazal/documents/content-store";
import { KeyLifecycleLive } from "@avazal/keys/key-lifecycle-live";
import { Layer } from "effect";
import { ServerConfigLive } from "../config";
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
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive)))
  )
).pipe(Layer.provideMerge(InfrastructureLive));
