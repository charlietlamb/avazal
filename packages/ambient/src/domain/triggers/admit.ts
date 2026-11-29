import { permits } from "@avazal/schema/access/org-permissions";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  AdmitRefusal,
  type Fired,
} from "@avazal/schema/ambient/triggers/fired";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Member } from "@avazal/schema/principal";
import { Either, Option } from "effect";
import { keyProblem } from "./key-problem";

export interface AdmitContext {
  readonly enabledAt: Date | null;
  readonly entitled: boolean;
  readonly keys: readonly CredentialView[];
  readonly message: Option.Option<ChatMessage>;
  readonly owner: Option.Option<Member>;
}

export interface Admitted {
  readonly agent: AgentPick;
  readonly member: Member;
}

const sentBeforeEnabled = (
  fired: Fired,
  context: AdmitContext
): Option.Option<AdmitRefusal> => {
  if (fired._tag === "Due") {
    return Option.none();
  }
  if (Option.isNone(context.message)) {
    return Option.some(AdmitRefusal.Unreadable());
  }
  return context.enabledAt === null ||
    context.message.value.sentAt < context.enabledAt
    ? Option.some(AdmitRefusal.BeforeEnabled())
    : Option.none();
};

export const admit = (
  trigger: Trigger,
  fired: Fired,
  context: AdmitContext
): Either.Either<Admitted, AdmitRefusal> => {
  const { agent } = trigger;
  if (!trigger.enabled || trigger.paused !== null || agent === null) {
    return Either.left(AdmitRefusal.Off());
  }
  if (Option.isNone(context.owner)) {
    return Either.left(AdmitRefusal.NoOwner());
  }
  const member = context.owner.value;
  if (
    trigger.scope === "team" &&
    !permits(member.role, { agent: ["manage"] })
  ) {
    return Either.left(AdmitRefusal.NotAdmin());
  }
  if (!context.entitled) {
    return Either.left(AdmitRefusal.FeatureOff());
  }
  const unseen = sentBeforeEnabled(fired, context);
  if (Option.isSome(unseen)) {
    return Either.left(unseen.value);
  }
  return Option.isSome(keyProblem(context.keys, trigger.scope, agent))
    ? Either.left(AdmitRefusal.KeyBroken())
    : Either.right({ agent, member });
};
