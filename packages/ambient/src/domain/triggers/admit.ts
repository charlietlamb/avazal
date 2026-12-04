import { permits } from "@avazal/schema/access/org-permissions";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import type {
  AdmitRefusal,
  Fired,
} from "@avazal/schema/ambient/triggers/fired";
import { pickOf, type Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Member } from "@avazal/schema/principal";
import { Either, Option } from "effect";
import { githubTriggers } from "./github-triggers";
import { keyProblem } from "./key-problem";

export interface MatchedThread {
  readonly message: ChatMessage;
  readonly page: ThreadPage;
}

export interface AdmitContext {
  readonly enabledAt: Date | null;
  readonly entitled: boolean;
  readonly keys: readonly Connection[];
  readonly owner: Option.Option<Member>;
  readonly thread: Option.Option<MatchedThread>;
}

export interface Admitted {
  readonly agent: AgentPick;
  readonly member: Member;
  readonly thread: Option.Option<MatchedThread>;
}

const refusal = (tag: AdmitRefusal["_tag"]): AdmitRefusal => ({ _tag: tag });

const unseenEvent = (
  trigger: Trigger,
  fired: Fired,
  context: AdmitContext
): Option.Option<AdmitRefusal> => {
  if (fired._tag === "Github") {
    return githubTriggers([trigger], fired.event).length === 0
      ? Option.some(refusal("Unreadable"))
      : Option.none();
  }
  if (fired._tag !== "Matched") {
    return Option.none();
  }
  if (Option.isNone(context.thread)) {
    return Option.some(refusal("Unreadable"));
  }
  return context.enabledAt === null ||
    context.thread.value.message.sentAt < context.enabledAt
    ? Option.some(refusal("BeforeEnabled"))
    : Option.none();
};

export const offRefusal = (trigger: Trigger): Option.Option<AdmitRefusal> =>
  !trigger.enabled || trigger.paused !== null || trigger.agent === null
    ? Option.some(refusal("Off"))
    : Option.none();

export const admit = (
  trigger: Trigger,
  fired: Fired,
  context: AdmitContext
): Either.Either<Admitted, AdmitRefusal> => {
  const off = offRefusal(trigger);
  if (Option.isSome(off)) {
    return Either.left(off.value);
  }
  if (Option.isNone(context.owner)) {
    return Either.left(refusal("NoOwner"));
  }
  const member = context.owner.value;
  if (
    trigger.scope === "team" &&
    !permits(member.role, { agent: ["manage"] })
  ) {
    return Either.left(refusal("NotAdmin"));
  }
  if (!context.entitled) {
    return Either.left(refusal("FeatureOff"));
  }
  const unseen = unseenEvent(trigger, fired, context);
  if (Option.isSome(unseen)) {
    return Either.left(unseen.value);
  }
  const agent = pickOf(trigger.agent);
  return agent === null ||
    Option.isSome(keyProblem(context.keys, trigger.scope, agent))
    ? Either.left(refusal("KeyBroken"))
    : Either.right({ agent, member, thread: context.thread });
};
