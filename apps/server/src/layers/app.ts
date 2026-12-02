import { AgentAccessLive } from "@avazal/auth/agents/agent-access";
import { OrganizationSettingsLive } from "@avazal/auth/organizations/organization-settings";
import { AutumnBillingLive } from "@avazal/billing/services/autumn-billing";
import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { Layer } from "effect";
import { KeyLifecycleLive } from "@/keys/repositories/key-lifecycle-live";
import {
  NativeSlackOrganizationsLive,
  NativeSlackServerLive,
} from "../agents/native-slack-pilot";
import { ServerConfigLive } from "../config";
import { AgentsLive, withRunControl } from "./agents";
import { AiLive } from "./ai";
import {
  AmbientLive,
  withAssistant,
  withBrain,
  withTriggerDispatch,
  withTriggerTry,
} from "./ambient";
import { FeaturesLive } from "./features";
import { InfrastructureLive } from "./infrastructure";
import { MailProviderLive } from "./mail";
import { TriggerDescribeLive } from "./trigger-describe";

const DomainLive = Layer.mergeAll(
  ServerConfigLive,
  OrganizationSettingsLive,
  KeyLifecycleLive,
  FeaturesLive.pipe(
    Layer.provide(DocumentContentStoreLive),
    Layer.provideMerge(AiLive),
    Layer.provideMerge(AgentAccessLive),
    Layer.provideMerge(
      AmbientLive.pipe(Layer.provideMerge(NativeSlackServerLive))
    ),
    Layer.provideMerge(TriggerDescribeLive),
    Layer.provideMerge(AgentsLive),
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive))),
    withRunControl,
    withTriggerDispatch,
    withTriggerTry,
    withBrain
  )
).pipe(
  Layer.provide(NativeSlackOrganizationsLive),
  Layer.provideMerge(InfrastructureLive)
);

export const AppLive = withAssistant(DomainLive);
