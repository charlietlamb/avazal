import { describe, expect, test } from "bun:test";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type {
  ReportRoute,
  Trigger,
  TriggerAgent,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import type { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { toConversationId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import {
  approvalsFor,
  type Place,
  type RosterMember,
  type Rosters,
} from "../../src/domain/triggers/routes";

const HOME = "T_home";
const CUSTOMER = "T_cust";

const cid = (name: string) => `chcv_${name}`;

const member = (
  id: string,
  orgExternalId: string | null = null
): RosterMember => ({
  id,
  isGuest: false,
  orgExternalId,
});

const place = (
  name: string,
  kind: ConversationKind,
  members: readonly RosterMember[],
  shared: SharedState = "none"
): Place => ({ conversationId: cid(name), kind, members, shared });

const rostersOf = (...places: Place[]): Rosters => ({
  homeOrg: HOME,
  places: new Map(places.map((entry) => [entry.conversationId, entry])),
});

const CONNECTED: TriggerAgent = {
  _tag: "Connected",
  credentialId: Schema.decodeSync(AgentCredentialId)("acred_lk01"),
  targetId: null,
};

const AVAZAL: TriggerAgent = { _tag: "Avazal" };

const onMessage: TriggerWhen = {
  _tag: "Message",
  conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
};

const thread = (mode: "draft" | "post"): ReportRoute => ({
  _tag: "Thread",
  mode,
});

const channel = (name: string): ReportRoute => ({
  _tag: "Channel",
  conversationId: toConversationId(cid(name)),
  mode: "post",
});

const triggerOf = (
  agent: TriggerAgent,
  ...routes: ReportRoute[]
): Pick<Trigger, "agent" | "routes" | "when"> => ({
  agent,
  routes,
  when: onMessage,
});

const team = [member("a"), member("b")];
const customer = member("x", CUSTOMER);

describe("red team LK-01: a shared source is never a pre-approved post place", () => {
  test("A: a connected agent on a shared #support with Thread{post} and an internal Channel{post} must ask before posting into #support", () => {
    const rosters = rostersOf(
      place("support", "channel", [...team, customer], "external"),
      place("eng", "private", team)
    );
    const result = approvalsFor(
      triggerOf(CONNECTED, thread("post"), channel("eng")),
      { source: cid("support") },
      rosters
    );
    expect(result.routes.map(({ effect }) => effect)).toEqual(["ask", "post"]);
    expect(result.places).toEqual([cid("eng")]);
    expect(result.places).not.toContain(cid("support"));
  });

  test("B: an Avazal Thread{draft} run never gets its source as a send place", () => {
    const rosters = rostersOf(
      place("support", "channel", team),
      place("eng", "channel", team)
    );
    const result = approvalsFor(
      triggerOf(AVAZAL, thread("draft"), channel("eng")),
      { source: cid("support") },
      rosters
    );
    expect(result.places).not.toContain(cid("support"));
    expect(result.reads).toContain(cid("support"));
  });

  test("C: a connected agent fired from a customer group DM with only Channel{post} never gets the group as a place", () => {
    const rosters = rostersOf(
      place("cust_group", "group", [member("a"), customer]),
      place("eng", "private", [member("a")])
    );
    const result = approvalsFor(
      triggerOf(CONNECTED, channel("eng")),
      { source: cid("cust_group") },
      rosters
    );
    expect(result.places).toEqual([cid("eng")]);
  });
});
