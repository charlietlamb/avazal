import { RunControl } from "@avazal/agents/services/run-control";
import { Rejected } from "@avazal/chat/domain/errors";
import {
  heldBy,
  sameClaim,
  selfClaim,
  selfEnd,
} from "@avazal/chat/domain/tasks/agent-claim";
import { AgentClaims } from "@avazal/chat/repositories/tasks/agent-claims";
import type { Target } from "@avazal/schema/agents/runs/harness";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import {
  type AgentClaim,
  type AgentHandoffMode,
  type AgentPick,
  type AgentRef,
  agentKey,
  agentRunning,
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
import { todoStartPrompt } from "./todo-handoff-prompt";
import { agentFieldOf, type ItemPath, makeTodoLists } from "./todo-lists";

const claimIn = (task: Task, fieldKey: string): AgentClaim | null => {
  const value = task.values[fieldKey];
  return value?._tag === "Agent" ? value.claim : null;
};

const captainIdOf = (agent: AgentRef) =>
  agent._tag === "Captain" ? agent.captainId : undefined;

const held = (holder: string) => Effect.fail(new ClaimHeld({ holder }));

export const makeTodoAgents = Effect.gen(function* () {
  const lists = yield* makeTodoLists;
  const claims = yield* AgentClaims;
  const choices = yield* makeAgentChoices;
  const runs = yield* RunControl;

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

  const choiceFor = (
    member: Member,
    agent: AgentRef,
    target: Target | null,
    mode: AgentHandoffMode
  ) =>
    Effect.flatMap(choices(member), (all) => {
      const key = agentKey(agent);
      const choice =
        all.find(
          (candidate) =>
            candidate.thread === undefined &&
            agentKey(candidate.agent) === key &&
            ((mode === "assign" && target === null) ||
              candidate.target?.id === target?.id)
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
    if (decision._tag === "Renew") {
      yield* claims.renew(member.organizationId, at.workItemId);
      return false;
    }
    yield* claims.record(member.organizationId, at.workItemId, {
      agent: self.ref,
      captain: self.captain,
      target: self.target,
      runId: self.runId,
      linkedFrom: member.agent?.client === "mcp" ? "mcp" : "api",
      viaUserId: member.userId,
      live: true,
    });
    return true;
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
    target: Target | null,
    mode: AgentHandoffMode,
    instructions: string | undefined,
    path: ItemPath
  ) {
    if (member.agent !== undefined) {
      return yield* new FieldReadOnly();
    }
    if (
      mode === "assign" &&
      at.active?.linkedFrom === "manual" &&
      (at.active.mode ?? "assign") === "assign" &&
      sameClaim(at.active, agent, target)
    ) {
      return false;
    }
    if (mode !== "assign" && (agent._tag === "Identity" || target === null)) {
      return yield* new Rejected({
        reason: "Pick a project for this handoff.",
      });
    }
    const choice = yield* choiceFor(member, agent, target, mode);
    if (mode !== "assign" && !choice.modes?.includes(mode)) {
      return yield* new Rejected({
        reason: "That agent cannot use this handoff mode.",
      });
    }
    const assign = claims.assign(member.organizationId, at.workItemId, {
      mode,
      instructions,
      conversationId: path.conversationId,
      agent: choice.agent,
      captain: choice.profile.captain,
      target: choice.target,
      runId: null,
      linkedFrom: "manual",
      viaUserId: member.userId,
      live: false,
    });
    if (
      mode !== "start" ||
      choice.agent._tag === "Identity" ||
      choice.target === null
    ) {
      yield* assign;
      return false;
    }
    const id = `tsk_${path.fileId}.${path.itemId}` as const;
    const run = yield* runs
      .startForTodo(
        member,
        {
          connectionId: choice.agent.connectionId,
          captainId: captainIdOf(choice.agent),
          targetId: choice.target.id,
          source: { _tag: "Object", id, label: "Todo" },
          title: at.title || "Todo handoff",
          prompt: todoStartPrompt(path, instructions),
          bound: false,
        },
        assign.pipe(
          Effect.filterOrDieMessage(
            (runId) => runId !== null,
            "Start requires a run ID"
          )
        )
      )
      .pipe(
        Effect.mapError((error) =>
          error._tag === "Rejected"
            ? error
            : new Rejected({ reason: error.message })
        )
      );
    if (run.state === "failed") {
      return yield* new Rejected({
        reason:
          "This handoff's launch failed. Check the linked run before starting another.",
      });
    }
    return true;
  });

  const link = Effect.fn("TodoAgents.link")(function* (
    member: Member,
    at: Claimed,
    runId: AgentRunId
  ) {
    if (member.agent !== undefined) {
      return yield* new FieldReadOnly();
    }
    if (at.active?.runId === runId) {
      return false;
    }
    const choice = (yield* choices(member)).find(
      ({ thread }) => thread?.id === runId
    );
    if (choice?.thread === undefined) {
      return yield* new Rejected({ reason: "Pick one of your threads." });
    }
    yield* claims.record(member.organizationId, at.workItemId, {
      agent: choice.agent,
      captain: choice.profile.captain,
      target: choice.target,
      runId,
      linkedFrom: "manual",
      viaUserId: member.userId,
      live: false,
    });
    return agentRunning({ runId, state: choice.thread.state });
  });

  const begin = (
    member: Member,
    path: ItemPath,
    at: Claimed,
    { agent, target, mode, runId, instructions }: AgentPick
  ) => {
    if (runId !== undefined) {
      return link(member, at, runId);
    }
    if (agent === "me") {
      return claimSelf(member, at);
    }
    if (agent === null) {
      return Effect.as(clear(member, at), false);
    }
    return choose(
      member,
      at,
      agent,
      target,
      mode ?? "assign",
      instructions,
      path
    );
  };

  const pick = Effect.fn("TodoAgents.pick")(function* (
    member: Member,
    path: ItemPath,
    request: AgentPick
  ) {
    const { agent, mode, runId, instructions } = request;
    if ((agent === "me" || agent === null) && mode !== undefined) {
      return yield* new Rejected({
        reason: "A handoff mode requires an agent choice.",
      });
    }
    if (runId !== undefined && (mode ?? "assign") !== "assign") {
      return yield* new Rejected({
        reason: "Linking a thread records ownership only.",
      });
    }
    if (instructions !== undefined && mode !== "inform" && mode !== "start") {
      return yield* new Rejected({
        reason: "Instructions need Inform or Start.",
      });
    }
    const at = yield* claimAt(member, path);
    const begun = yield* begin(member, path, at, request);
    return yield* begun ? at.started : at.reread;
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
