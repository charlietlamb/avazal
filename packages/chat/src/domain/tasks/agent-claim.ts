import type { AgentIdentityId } from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type {
  CaptainSnapshot,
  HarnessId,
  Target,
} from "@avazal/schema/agents/runs/harness";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  type AgentClaim,
  type AgentHandoffMode,
  type AgentProfile,
  type AgentRef,
  type AgentState,
  agentKey,
  type ClaimLink,
  type ClaimPerson,
  type ClaimSource,
  type InformDelivery,
  sameAgent,
} from "@avazal/schema/tasks/agent-claim";
import {
  type Task,
  type TaskField,
  taskDone,
} from "@avazal/schema/tasks/tasks";
import type { DevelopmentChip, WorkItemId } from "@avazal/schema/tasks/work";
import { DateTime, Duration } from "effect";
import type { TodoValues } from "./todo-field";

export const STALE_AFTER = Duration.minutes(30);

export interface ClaimRun {
  readonly captain: CaptainSnapshot | null;
  readonly externalUrl: string | null;
  readonly harness: HarnessId;
  readonly state: RunState;
  readonly updatedAt: Date;
}

export interface ClaimRecord {
  readonly agent: AgentRef;
  readonly captain: CaptainSnapshot | null;
  readonly createdAt: Date;
  readonly endedAt: Date | null;
  readonly heartbeatAt: Date | null;
  readonly informDelivery?: InformDelivery;
  readonly informedAt?: Date;
  readonly instructions?: string;
  readonly linkedFrom: ClaimSource;
  readonly links: readonly ClaimLink[];
  readonly mode?: AgentHandoffMode;
  readonly run: ClaimRun | null;
  readonly runId: AgentRunId | null;
  readonly target: Target | null;
  readonly via: ClaimPerson | null;
}

export interface ItemClaims {
  readonly active: ClaimRecord | null;
  readonly history: readonly ClaimRecord[];
}

export interface ItemProgress {
  readonly development: DevelopmentChip | undefined;
  readonly done: boolean;
}

export interface AgentNames {
  readonly connections: ReadonlyMap<string, HarnessId>;
  readonly identities: ReadonlyMap<
    AgentIdentityId,
    {
      readonly harness: HarnessId | null;
      readonly name: string;
      readonly picture: string;
    }
  >;
}

const RUN_STATES: Readonly<Record<RunState, AgentState>> = {
  queued: "pending",
  working: "working",
  needs_input: "needs_you",
  review: "done",
  done: "done",
  failed: "failed",
  cancelled: "failed",
  undone: "failed",
};

const LAPSES: ReadonlySet<AgentState> = new Set(["pending", "working"]);
const SHIPPED: ReadonlySet<AgentState> = new Set(["done", "stale"]);

const lastSeen = (claim: ClaimRecord) =>
  Math.max(
    claim.createdAt.getTime(),
    claim.heartbeatAt?.getTime() ?? 0,
    claim.run?.updatedAt.getTime() ?? 0
  );

const ownState = (claim: ClaimRecord, done: boolean): AgentState => {
  if (claim.run !== null) {
    return RUN_STATES[claim.run.state];
  }
  if (done) {
    return "done";
  }
  return claim.heartbeatAt === null ? "pending" : "working";
};

const pullState = (development: DevelopmentChip | undefined) => {
  if (development?.kind !== "pull") {
    return null;
  }
  if (development.state === "merged") {
    return "merged";
  }
  return development.state === "open" ? "pr_open" : null;
};

export const claimState = (
  claim: ClaimRecord,
  progress: ItemProgress,
  now: Date
): AgentState => {
  const own = ownState(claim, progress.done);
  const lapsed =
    (claim.mode === undefined ||
      claim.run !== null ||
      claim.heartbeatAt !== null) &&
    LAPSES.has(own) &&
    now.getTime() - lastSeen(claim) > Duration.toMillis(STALE_AFTER);
  const state = lapsed ? "stale" : own;
  const pull = pullState(progress.development);
  return pull !== null && SHIPPED.has(state) ? pull : state;
};

const captainOf = (claim: Pick<ClaimRecord, "captain" | "run">) =>
  claim.captain ?? claim.run?.captain;

export const profileOf = (
  claim: Pick<ClaimRecord, "agent" | "captain" | "run">,
  names: AgentNames
): AgentProfile => {
  const { agent } = claim;
  if (agent._tag === "Identity") {
    const identity = names.identities.get(agent.identityId);
    return {
      name: identity?.name ?? "Agent",
      harness: identity?.harness ?? null,
      picture: identity?.picture ?? null,
      captain: null,
    };
  }
  const harness =
    names.connections.get(agent.connectionId) ?? claim.run?.harness ?? null;
  const captain = agent._tag === "Captain" ? (captainOf(claim) ?? null) : null;
  const harnessName = harness === null ? "Agent" : HARNESS_INFO[harness].name;
  return {
    name: captain?.name ?? harnessName,
    harness,
    picture: null,
    captain,
  };
};

const linksOf = (claim: ClaimRecord, profile: AgentProfile) =>
  claim.run?.externalUrl
    ? [...claim.links, { label: profile.name, url: claim.run.externalUrl }]
    : claim.links;

const at = (date: Date) => DateTime.unsafeFromDate(date);

export const claimOf = (
  claims: ItemClaims & { readonly active: ClaimRecord },
  progress: ItemProgress,
  names: AgentNames,
  now: Date
): AgentClaim => {
  const { active } = claims;
  const profile = profileOf(active, names);
  return {
    agent: active.agent,
    profile,
    target: active.target,
    runId: active.runId,
    state: claimState(active, progress, now),
    mode: active.mode,
    instructions: active.instructions,
    informDelivery: active.informDelivery,
    informedAt: active.informedAt && at(active.informedAt),
    via: active.via,
    linkedFrom: active.linkedFrom,
    links: linksOf(active, profile),
    heartbeatAt: active.heartbeatAt === null ? null : at(active.heartbeatAt),
    since: at(active.createdAt),
    history: claims.history.map((past) => ({
      agent: past.agent,
      profile: profileOf(past, names),
      since: at(past.createdAt),
      endedAt: at(past.endedAt ?? past.createdAt),
    })),
  };
};

export const withClaims = (
  values: TodoValues,
  tasks: readonly Task[],
  fields: readonly TaskField[],
  agentField: string,
  read: {
    readonly claims: ReadonlyMap<WorkItemId, ItemClaims>;
    readonly names: AgentNames;
  },
  now: Date
): TodoValues => {
  const merged = new Map(values);
  for (const task of tasks) {
    const item =
      task.work === undefined ? undefined : read.claims.get(task.work.id);
    if (task.work !== undefined && item?.active) {
      const claim = claimOf(
        { ...item, active: item.active },
        {
          done: taskDone(fields, task) ?? false,
          development: task.work.development,
        },
        read.names,
        now
      );
      merged.set(task.work.id, {
        ...merged.get(task.work.id),
        [agentField]: { _tag: "Agent", claim },
      });
    }
  }
  return merged;
};

export type SelfClaim =
  | { readonly _tag: "Claim" }
  | { readonly _tag: "Renew" }
  | { readonly _tag: "End" }
  | { readonly _tag: "Nothing" }
  | { readonly _tag: "Held"; readonly holder: string };

const held = (claim: AgentClaim): SelfClaim => ({
  _tag: "Held",
  holder: claim.profile.name,
});

export const selfClaim = (
  active: AgentClaim | null,
  me: AgentRef
): SelfClaim => {
  if (active === null) {
    return { _tag: "Claim" };
  }
  if (heldBy(active, me)) {
    return { _tag: "Renew" };
  }
  return active.linkedFrom !== "manual" && active.state === "stale"
    ? { _tag: "Claim" }
    : held(active);
};

export const heldBy = (active: AgentClaim | null, me: AgentRef) =>
  active !== null && sameAgent(active.agent, me);

export const selfEnd = (active: AgentClaim | null, me: AgentRef): SelfClaim => {
  if (active === null) {
    return { _tag: "Nothing" };
  }
  return heldBy(active, me) ? { _tag: "End" } : held(active);
};

export const sameClaim = (
  active: Pick<AgentClaim, "agent" | "target"> | null,
  agent: AgentRef,
  target: Target | null
) =>
  active !== null &&
  agentKey(active.agent) === agentKey(agent) &&
  active.target?.id === target?.id;
