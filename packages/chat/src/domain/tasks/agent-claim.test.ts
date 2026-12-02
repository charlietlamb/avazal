import { describe, expect, test } from "bun:test";
import { AgentIdentityId } from "@avazal/schema/agents/identity";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { AgentClaim, AgentRef } from "@avazal/schema/tasks/agent-claim";
import { DateTime } from "effect";
import {
  type AgentNames,
  type ClaimRecord,
  claimState,
  heldBy,
  profileOf,
  sameClaim,
  selfClaim,
  selfEnd,
} from "./agent-claim";

const NOW = new Date("2026-12-01T12:00:00Z");
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000);

const CONNECTION = AgentConnectionId.make("acred_tablestorylong");
const IDENTITY = AgentIdentityId.make("agid_hatfloorriver");
const OTHER_IDENTITY = AgentIdentityId.make("agid_lakespokenmild");

const identity: AgentRef = { _tag: "Identity", identityId: IDENTITY };
const other: AgentRef = { _tag: "Identity", identityId: OTHER_IDENTITY };
const harness: AgentRef = { _tag: "Harness", connectionId: CONNECTION };
const captainRef: AgentRef = {
  _tag: "Captain",
  connectionId: CONNECTION,
  captainId: "cap_1",
};

const CAPTAIN = {
  id: "cap_1",
  name: "Juno",
  avatar: { background: "#223", emoji: "🦉", picture: null },
  crew: 3,
};

const record = (patch: Partial<ClaimRecord> = {}): ClaimRecord => ({
  agent: identity,
  captain: null,
  createdAt: minutesAgo(5),
  endedAt: null,
  heartbeatAt: minutesAgo(5),
  linkedFrom: "mcp",
  links: [],
  run: null,
  runId: null,
  target: null,
  via: null,
  ...patch,
});

const open = { done: false, development: undefined };

const names: AgentNames = {
  connections: new Map([[CONNECTION, "claude" as const]]),
  identities: new Map([
    [IDENTITY, { name: "Scout", harness: "codex", picture: "/scout.png" }],
  ]),
};

const claim = (patch: Partial<AgentClaim> = {}): AgentClaim => ({
  agent: other,
  profile: { name: "Ranger", harness: null, picture: null, captain: null },
  target: null,
  runId: null,
  state: "working",
  via: null,
  linkedFrom: "mcp",
  links: [],
  heartbeatAt: null,
  since: DateTime.unsafeFromDate(minutesAgo(5)),
  history: [],
  ...patch,
});

describe("claimState", () => {
  test("a claim without a heartbeat is pending and one with a heartbeat is working", () => {
    expect([
      claimState(record({ heartbeatAt: null }), open, NOW),
      claimState(record(), open, NOW),
    ]).toEqual(["pending", "working"]);
  });

  test("it goes stale after 30 minutes without activity, never before", () => {
    expect([
      claimState(
        record({ createdAt: minutesAgo(90), heartbeatAt: minutesAgo(30) }),
        open,
        NOW
      ),
      claimState(
        record({ createdAt: minutesAgo(90), heartbeatAt: minutesAgo(31) }),
        open,
        NOW
      ),
      claimState(
        record({ createdAt: minutesAgo(31), heartbeatAt: null }),
        open,
        NOW
      ),
    ]).toEqual(["working", "stale", "stale"]);
  });

  test("a heartbeat renews a stale claim", () => {
    const lapsed = record({
      createdAt: minutesAgo(90),
      heartbeatAt: minutesAgo(45),
    });
    expect([
      claimState(lapsed, open, NOW),
      claimState({ ...lapsed, heartbeatAt: minutesAgo(1) }, open, NOW),
    ]).toEqual(["stale", "working"]);
  });

  test("a done item reads done and its pull request wins", () => {
    expect([
      claimState(record(), { done: true, development: undefined }, NOW),
      claimState(
        record(),
        {
          done: true,
          development: { kind: "pull", label: "#4", state: "merged" },
        },
        NOW
      ),
      claimState(
        record({ createdAt: minutesAgo(90), heartbeatAt: null }),
        {
          done: false,
          development: { kind: "pull", label: "#4", state: "open" },
        },
        NOW
      ),
    ]).toEqual(["done", "merged", "pr_open"]);
  });

  test("a bound run's state wins over the heartbeat", () => {
    const run = (
      state: NonNullable<ClaimRecord["run"]>["state"],
      updatedAt = NOW
    ) =>
      record({
        heartbeatAt: null,
        run: {
          state,
          harness: "claude",
          captain: null,
          externalUrl: null,
          updatedAt,
        },
      });
    expect([
      claimState(run("queued"), open, NOW),
      claimState(run("needs_input"), open, NOW),
      claimState(run("failed"), open, NOW),
      claimState(run("done"), open, NOW),
      claimState(run("working", minutesAgo(40)), open, NOW),
      claimState(
        { ...run("working", minutesAgo(40)), createdAt: minutesAgo(40) },
        open,
        NOW
      ),
    ]).toEqual(["pending", "needs_you", "failed", "done", "working", "stale"]);
  });
});

describe("selfClaim", () => {
  test("an open item is claimed and a held one renewed", () => {
    expect([
      selfClaim(null, identity),
      selfClaim(claim({ agent: identity }), identity),
    ]).toEqual([{ _tag: "Claim" }, { _tag: "Renew" }]);
  });

  test("a live claim of another agent is held", () => {
    expect(selfClaim(claim(), identity)).toEqual({
      _tag: "Held",
      holder: "Ranger",
    });
  });

  test("a stale claim of another agent is replaced", () => {
    expect(selfClaim(claim({ state: "stale" }), identity)).toEqual({
      _tag: "Claim",
    });
  });

  test("a manual pick wins even once stale", () => {
    expect(
      selfClaim(claim({ linkedFrom: "manual", state: "stale" }), identity)
    ).toEqual({ _tag: "Held", holder: "Ranger" });
  });
});

describe("selfEnd", () => {
  test("null ends only the caller's own claim", () => {
    expect([
      selfEnd(null, identity),
      selfEnd(claim({ agent: identity }), identity),
      selfEnd(claim(), identity),
    ]).toEqual([
      { _tag: "Nothing" },
      { _tag: "End" },
      { _tag: "Held", holder: "Ranger" },
    ]);
  });

  test("heldBy matches the agent reference, not its name", () => {
    expect([
      heldBy(claim({ agent: harness }), harness),
      heldBy(claim({ agent: harness }), captainRef),
      heldBy(null, harness),
    ]).toEqual([true, false, false]);
  });
});

describe("sameClaim", () => {
  test("the same agent in another project is a different pick", () => {
    const project = { id: "p1", label: "Web" };
    const active = claim({ agent: harness, target: project });
    expect([
      sameClaim(active, harness, project),
      sameClaim(active, harness, { id: "p2", label: "Docs" }),
      sameClaim(null, harness, project),
    ]).toEqual([true, false, false]);
  });
});

describe("profileOf", () => {
  test("a captain shows its snapshot, falling back to the run's", () => {
    expect([
      profileOf({ agent: captainRef, captain: CAPTAIN, run: null }, names),
      profileOf(
        {
          agent: captainRef,
          captain: null,
          run: {
            state: "working",
            harness: "claude",
            captain: CAPTAIN,
            externalUrl: null,
            updatedAt: NOW,
          },
        },
        names
      ),
    ]).toEqual([
      { name: "Juno", harness: "claude", picture: null, captain: CAPTAIN },
      { name: "Juno", harness: "claude", picture: null, captain: CAPTAIN },
    ]);
  });

  test("an identity shows its name and picture, a connection its harness", () => {
    expect([
      profileOf({ agent: identity, captain: null, run: null }, names),
      profileOf({ agent: harness, captain: null, run: null }, names),
      profileOf({ agent: other, captain: null, run: null }, names),
    ]).toEqual([
      { name: "Scout", harness: "codex", picture: "/scout.png", captain: null },
      { name: "Claude Code", harness: "claude", picture: null, captain: null },
      { name: "Agent", harness: null, picture: null, captain: null },
    ]);
  });
});
