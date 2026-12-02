import { Rejected } from "@avazal/chat/domain/errors";
import {
  heldBy,
  sameClaim,
  selfClaim,
  selfEnd,
} from "@avazal/chat/domain/tasks/agent-claim";
import { AgentClaims } from "@avazal/chat/repositories/tasks/agent-claims";
import type { Target } from "@avazal/schema/agents/runs/harness";
import type { Member } from "@avazal/schema/principal";
import {
  type AgentClaim,
  type AgentPick,
  type AgentRef,
  agentKey,
} from "@avazal/schema/tasks/agent-claim";
import type { Task } from "@avazal/schema/tasks/tasks";
import {
  ClaimHeld,
  FieldNotFound,
  FieldReadOnly,
  IdentityRequired,
  todoFieldKey,
} from "@avazal/schema/tasks/todo-fields";
import { Effect, Option } from "effect";
import { makeAgentChoices } from "../../agents/agent-choices";
import { agentFieldOf, type ItemPath, makeTodoLists } from "./todo-lists";

const claimIn = (task: Task, fieldKey: string): AgentClaim | null => {
  const value = task.values[fieldKey];
  return value?._tag === "Agent" ? value.claim : null;
};

const held = (holder: string) => Effect.fail(new ClaimHeld({ holder }));

export const makeTodoAgents = Effect.gen(function* () {
  const lists = yield* makeTodoLists;
  const claims = yield* AgentClaims;
  const choices = yield* makeAgentChoices;

  const selfOf = Effect.fn("TodoAgents.selfOf")(function* (member: Member) {
    const agent = member.agent;
    if (agent?.run !== undefined) {
      const run = yield* claims.runAgent(
        member.organizationId,
        agent.run.runId
      );
      if (Option.isSome(run) && run.value.connectionId !== null) {
        const { captain, connectionId, target } = run.value;
        const ref: AgentRef =
          captain === null
            ? { _tag: "Harness", connectionId }
            : { _tag: "Captain", connectionId, captainId: captain.id };
        return { ref, captain, target, runId: agent.run.runId };
      }
    }
    if (agent?.identityId === undefined) {
      return yield* new IdentityRequired();
    }
    return {
      ref: {
        _tag: "Identity",
        identityId: agent.identityId,
      } as AgentRef,
      captain: null,
      target: null,
      runId: null,
    };
  });

  const choiceFor = (member: Member, agent: AgentRef, target: Target | null) =>
    Effect.flatMap(choices(member), (all) => {
      const key = agentKey(agent);
      const choice =
        all.find(
          (candidate) =>
            agentKey(candidate.agent) === key &&
            (target === null || candidate.target?.id === target.id)
        ) ?? null;
      return choice === null
        ? Effect.fail(new Rejected({ reason: "Pick one of your agents." }))
        : Effect.succeed(choice);
    });

  const claimAt = Effect.fn("TodoAgents.claimAt")(function* (
    member: Member,
    path: ItemPath
  ) {
    const found = yield* lists.item(member, path);
    const field = agentFieldOf(found.fields);
    if (field === undefined) {
      return yield* new FieldNotFound();
    }
    const active = claimIn(yield* found.reread, todoFieldKey(field.id));
    return { ...found, active };
  });

  type Claimed = Effect.Effect.Success<ReturnType<typeof claimAt>>;

  const claimSelf = Effect.fn("TodoAgents.claimSelf")(function* (
    member: Member,
    at: Claimed
  ) {
    const self = yield* selfOf(member);
    const decision = selfClaim(at.active, self.ref);
    if (decision._tag === "Held") {
      return yield* held(decision.holder);
    }
    yield* decision._tag === "Renew"
      ? claims.renew(member.organizationId, at.workItemId)
      : claims.record(member.organizationId, at.workItemId, {
          agent: self.ref,
          captain: self.captain,
          target: self.target,
          runId: self.runId,
          linkedFrom: member.agent?.client === "mcp" ? "mcp" : "api",
          viaUserId: member.userId,
          live: true,
        });
  });

  const clear = Effect.fn("TodoAgents.clear")(function* (
    member: Member,
    at: Claimed
  ) {
    if (member.agent !== undefined) {
      const decision = selfEnd(at.active, (yield* selfOf(member)).ref);
      if (decision._tag === "Held") {
        return yield* held(decision.holder);
      }
    }
    yield* claims.end(member.organizationId, at.workItemId);
  });

  const choose = Effect.fn("TodoAgents.choose")(function* (
    member: Member,
    at: Claimed,
    agent: AgentRef,
    target: Target | null
  ) {
    if (member.agent !== undefined) {
      return yield* new FieldReadOnly();
    }
    if (
      at.active?.linkedFrom === "manual" &&
      sameClaim(at.active, agent, target)
    ) {
      return;
    }
    const choice = yield* choiceFor(member, agent, target);
    yield* claims.record(member.organizationId, at.workItemId, {
      agent: choice.agent,
      captain: choice.profile.captain,
      target: choice.target,
      runId: null,
      linkedFrom: "manual",
      viaUserId: member.userId,
      live: false,
    });
  });

  const pick = Effect.fn("TodoAgents.pick")(function* (
    member: Member,
    path: ItemPath,
    { agent, target }: AgentPick
  ) {
    const at = yield* claimAt(member, path);
    if (agent === "me") {
      yield* claimSelf(member, at);
    } else if (agent === null) {
      yield* clear(member, at);
    } else {
      yield* choose(member, at, agent, target);
    }
    return yield* at.reread;
  });

  const touch = Effect.fn("TodoAgents.touch")(function* (
    member: Member,
    path: ItemPath
  ) {
    if (member.agent === undefined) {
      return;
    }
    const at = yield* claimAt(member, path).pipe(
      Effect.catchTag("FieldNotFound", () => Effect.succeed(null))
    );
    if (at !== null && heldBy(at.active, (yield* selfOf(member)).ref)) {
      yield* claims.renew(member.organizationId, at.workItemId);
    }
  });

  return { pick, touch };
});
