import { AgentAccessLive } from "@avazal/auth/agents/agent-access";
import { OrganizationSettingsLive } from "@avazal/auth/organizations/organization-settings";
import { AutumnBillingLive } from "@avazal/billing/services/autumn-billing";
import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { Layer } from "effect";
import { KeyLifecycleLive } from "@/keys/repositories/key-lifecycle-live";
import { ServerConfigLive } from "../config";
import { AgentsLive, withRunControl } from "./agents";
import { AiLive } from "./ai";
import {
  AmbientLive,
  withBrain,
  withTriggerDispatch,
  withTriggerTry,
} from "./ambient";
import { BrainL0Live } from "./brain-l0";
import { BrainL1Live } from "./brain-l1";
import { BrainL2Live } from "./brain-l2";
import { BrainL3Live } from "./brain-l3";
import { BrainL4Live } from "./brain-l4";
import { BrainL5Live } from "./brain-l5";
import { BrainL6Live } from "./brain-l6";
import { BrainL7Live } from "./brain-l7";
import { FeaturesLive } from "./features";
import { InfrastructureLive } from "./infrastructure";
import { MailProviderLive } from "./mail";

const BrainLanesLive = Layer.mergeAll(
  BrainL0Live,
  BrainL1Live,
  BrainL2Live,
  BrainL3Live,
  BrainL4Live,
  BrainL5Live,
  BrainL6Live,
  BrainL7Live
);

const DomainLive = Layer.mergeAll(
  ServerConfigLive,
  OrganizationSettingsLive,
  KeyLifecycleLive,
  FeaturesLive.pipe(
    Layer.provide(DocumentContentStoreLive),
    Layer.provideMerge(AiLive),
    Layer.provideMerge(AgentAccessLive),
    Layer.provideMerge(AmbientLive),
    Layer.provideMerge(AgentsLive),
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive))),
    withRunControl,
    withTriggerDispatch,
    withTriggerTry,
    withBrain
  )
).pipe(Layer.provideMerge(InfrastructureLive));

export const AppLive = BrainLanesLive.pipe(Layer.provideMerge(DomainLive));
