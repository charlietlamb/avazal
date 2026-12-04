import { describe, expect, test } from "bun:test";
import { Connection } from "@avazal/schema/agents/connections/connection";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import {
  type GithubRepositoryId,
  NEW_GITHUB,
} from "@avazal/schema/ambient/triggers/github-when";
import {
  type Trigger,
  type TriggerSource,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Member } from "@avazal/schema/principal";
import { Effect, Either, Option, Schema } from "effect";
import { type Admitted, admit } from "../src/domain/triggers/admit";
import { startOf } from "../src/services/dispatch/trigger-starts";

const KEY = AgentConnectionId.make("acred_shared");

const member = Schema.decodeSync(Member)({
  _tag: "Member",
  userId: "u_owner",
  organizationId: "org_a",
  memberId: "mem_owner",
  role: "owner",
});

const key = Schema.decodeSync(Connection)({
  id: KEY,
  harness: "capy",
  label: "Capy",
  principal: "capy",
  provider: "capy",
  access: { _tag: "Key", hint: "…123" },
  shared: true,
  mine: true,
  status: "ok",
  targets: [],
  createdAt: "2026-11-01T00:00:00.000Z",
});

const trigger = (source: TriggerSource): Trigger => ({
  id: TriggerId.make("trg_a"),
  name: "Watch",
  scope: "team",
  when: whenOf(source),
  agent: { _tag: "Connected", connectionId: KEY, targetId: "demo" },
  routes: [],
  prompt: "Review it.",
  ownerId: "u_owner",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
});

const event = (patch: Partial<GithubEvent> = {}): GithubEvent =>
  ({
    family: "pullRequests",
    event: "pushed",
    deliveryId: "d1",
    installationId: "7",
    repositoryId: "42" as GithubRepositoryId,
    repositoryName: "acme/api",
    branch: "main",
    number: 9,
    title: "Fix it",
    url: "https://github.com/acme/api/pull/9",
    actor: { login: "ada", type: "User" },
    draft: false,
    external: false,
    ...patch,
  }) as GithubEvent;

const context = {
  owner: Option.some(member),
  enabledAt: new Date(0),
  entitled: true,
  keys: [key],
  thread: Option.none(),
};

const watching = trigger(NEW_GITHUB);

const start = (fired: GithubEvent, admitted: Admitted) => {
  const run = Option.getOrThrow(
    Effect.runSync(
      startOf(
        {
          trigger: watching,
          organizationId: "org_a",
          owner: Option.some(member),
          ownerTimeZone: null,
          enabledAt: new Date(0),
        } as never,
        { _tag: "Github", event: fired },
        admitted
      )
    )
  );
  if (!("draft" in run)) {
    throw new Error("Expected a connected GitHub run");
  }
  return run;
};

const admitted = (): Admitted => {
  const decision = admit(watching, { _tag: "Github", event: event() }, context);
  return Either.getOrThrow(decision);
};

describe("admit on a GitHub fire", () => {
  test("admits an event the reloaded trigger still matches", () => {
    expect(
      Either.isRight(
        admit(watching, { _tag: "Github", event: event() }, context)
      )
    ).toBe(true);
  });

  test("refuses when an edit removed the event's repository", () => {
    const edited = trigger({
      ...NEW_GITHUB,
      repositories: {
        _tag: "Only",
        values: ["43" as GithubRepositoryId],
      },
    });
    const decision = admit(edited, { _tag: "Github", event: event() }, context);
    expect(Either.isLeft(decision) && decision.left._tag).toBe("Unreadable");
  });
});

describe("startOf a GitHub fire", () => {
  test("a burst of pushes shares one subject and forwards later events", () => {
    const first = start(event({ deliveryId: "d1" }), admitted());
    const second = start(event({ deliveryId: "d2" }), admitted());
    expect(second.thread).toBe(first.thread);
    expect(second.runId).not.toBe(first.runId);
    expect(second.followUp?.key).toBe("d2");
    expect(second.followUp?.text).toContain("#9");
  });

  test("redelivery of the same delivery gives the same run id", () => {
    expect(start(event(), admitted()).runId).toBe(
      start(event(), admitted()).runId
    );
  });

  test("another pull request is another subject", () => {
    expect(start(event({ number: 10 }), admitted()).thread).not.toBe(
      start(event(), admitted()).thread
    );
  });

  test("the packet says draft and fences fork pull requests", () => {
    const { draft } = start(
      event({ event: "opened", draft: true, external: true }),
      admitted()
    );
    expect(draft.prompt).toContain("is a draft");
    expect(draft.prompt).toContain("from a fork");
    expect(draft.prompt).toContain("untrusted");
    expect(start(event(), admitted()).draft.prompt).not.toContain("fork");
  });
});
