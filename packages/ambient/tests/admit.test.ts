import { describe, expect, test } from "bun:test";
import { Connection } from "@avazal/schema/agents/connections/connection";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
  SlackMemberId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { Member } from "@avazal/schema/principal";
import { Either, Option, Schema } from "effect";
import {
  type AdmitContext,
  admit,
  type MatchedThread,
} from "../src/domain/triggers/admit";

const KEY = AgentConnectionId.make("acred_shared");
const ENABLED_AT = new Date("2026-11-20T00:00:00Z");

const memberAs = (role: "owner" | "admin" | "member") =>
  Schema.decodeSync(Member)({
    _tag: "Member",
    userId: "u_owner",
    organizationId: "org_a",
    memberId: "mem_owner",
    role,
  });

const keyWith = (status: "ok" | "broken", shared: boolean) =>
  Schema.decodeSync(Connection)({
    id: KEY,
    harness: "capy",
    label: "Capy",
    principal: "capy",
    provider: "capy",
    access: { _tag: "Key", hint: "…123" },
    shared,
    mine: true,
    status,
    targets: [],
    createdAt: "2026-11-01T00:00:00.000Z",
  });

const sentAt = (at: string): ChatMessage => ({
  conversationId: ConversationId.make("chcv_support"),
  id: ExternalId.make("m1"),
  sentAt: new Date(at),
  author: { _tag: "Member", memberId: ExternalId.make("U0ALICE") },
  kind: "message",
  system: null,
  content: plainRichText("Checkout fails"),
  attachments: [],
  thread: null,
  files: [],
  reactions: [],
  pinned: false,
  editedAt: null,
  restricted: null,
  deletedAt: null,
});

const threadOf = (message: ChatMessage): MatchedThread => {
  const page: ThreadPage = { root: message, replies: [], members: [] };
  return { message, page };
};

const trigger: Trigger = {
  id: TriggerId.make("trg_a"),
  name: "Support bugs",
  scope: "team",
  when: {
    _tag: "Message",
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  },
  agent: { _tag: "Connected", connectionId: KEY, targetId: "demo" },
  routes: [{ _tag: "Thread", mode: "draft" }],
  prompt: "Find the cause.",
  ownerId: "u_owner",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
};

const matched: Fired = {
  _tag: "Matched",
  conversationId: ConversationId.make("chcv_support"),
  messageId: ExternalId.make("m1"),
};

const due: Fired = { _tag: "Due", slot: new Date("2026-11-30T09:00:00Z") };

const context: AdmitContext = {
  owner: Option.some(memberAs("admin")),
  entitled: true,
  enabledAt: ENABLED_AT,
  keys: [keyWith("ok", true)],
  thread: Option.some(threadOf(sentAt("2026-11-28T10:00:00Z"))),
};

const outcome = (result: ReturnType<typeof admit>) =>
  Either.match(result, {
    onLeft: (refusal) => refusal._tag,
    onRight: () => "Admitted",
  });

describe("admit", () => {
  test.each([
    {
      name: "a live team trigger with a shared key",
      trigger,
      fired: matched,
      context,
      expected: "Admitted",
    },
    {
      name: "a disabled trigger",
      trigger: { ...trigger, enabled: false },
      fired: matched,
      context,
      expected: "Off",
    },
    {
      name: "a paused trigger",
      trigger: {
        ...trigger,
        paused: {
          reason: "daily_limit" as const,
          until: null,
          since: ENABLED_AT,
        },
      },
      fired: matched,
      context,
      expected: "Off",
    },
    {
      name: "a disconnected agent",
      trigger: { ...trigger, agent: null },
      fired: matched,
      context,
      expected: "Off",
    },
    {
      name: "an owner who left",
      trigger,
      fired: matched,
      context: { ...context, owner: Option.none() },
      expected: "NoOwner",
    },
    {
      name: "TP-09: a team trigger whose owner isn't an admin",
      trigger,
      fired: matched,
      context: { ...context, owner: Option.some(memberAs("member")) },
      expected: "NotAdmin",
    },
    {
      name: "a personal trigger from a plain member",
      trigger: { ...trigger, scope: "personal" as const },
      fired: matched,
      context: { ...context, owner: Option.some(memberAs("member")) },
      expected: "Admitted",
    },
    {
      name: "PD-04: an org without the triggers feature",
      trigger,
      fired: matched,
      context: { ...context, entitled: false },
      expected: "FeatureOff",
    },
    {
      name: "a message the owner can't read",
      trigger,
      fired: matched,
      context: { ...context, thread: Option.none() },
      expected: "Unreadable",
    },
    {
      name: "a message sent before the trigger was enabled",
      trigger,
      fired: matched,
      context: {
        ...context,
        thread: Option.some(threadOf(sentAt("2026-11-19T23:59:59Z"))),
      },
      expected: "BeforeEnabled",
    },
    {
      name: "a trigger never enabled",
      trigger,
      fired: matched,
      context: { ...context, enabledAt: null },
      expected: "BeforeEnabled",
    },
    {
      name: "a broken key",
      trigger,
      fired: matched,
      context: { ...context, keys: [keyWith("broken", true)] },
      expected: "KeyBroken",
    },
    {
      name: "a team trigger on an unshared key",
      trigger,
      fired: matched,
      context: { ...context, keys: [keyWith("ok", false)] },
      expected: "KeyBroken",
    },
    {
      name: "TP-08: a stored pick that isn't a listed API key, such as a subscription",
      trigger: {
        ...trigger,
        agent: {
          _tag: "Connected" as const,
          connectionId: AgentConnectionId.make("acred_subscription"),
          targetId: "demo",
        },
      },
      fired: matched,
      context,
      expected: "KeyBroken",
    },
    {
      name: "a legacy Avazal choice without a Slack pin still needs a connected key",
      trigger: { ...trigger, agent: { _tag: "Avazal" as const } },
      fired: matched,
      context,
      expected: "KeyBroken",
    },
    {
      name: "a pinned Slack rule is off without the native executor",
      trigger: {
        ...trigger,
        scope: "personal" as const,
        when: {
          _tag: "Message" as const,
          conditions: [
            {
              fieldId: "where",
              op: { _tag: "Is" as const, values: [matched.conversationId] },
            },
          ],
        },
        routes: [{ _tag: "Me" as const }],
        agent: {
          _tag: "Avazal" as const,
          slack: {
            destination: {
              accountId: ChatAccountId.make("chac_owner"),
              workspaceId: ChatWorkspaceId.make("chws_team"),
              memberId: SlackMemberId.make("U0ALICE"),
            },
            recipe: "forward" as const,
          },
        },
      },
      fired: matched,
      context,
      expected: "FeatureOff",
    },
    {
      name: "a schedule slot needs no message",
      trigger,
      fired: due,
      context: { ...context, thread: Option.none(), enabledAt: null },
      expected: "Admitted",
    },
    {
      name: "the feature check comes before the key check, so an unentitled org is never paused",
      trigger,
      fired: matched,
      context: { ...context, entitled: false, keys: [] },
      expected: "FeatureOff",
    },
  ])("$name: $expected", ({ trigger, fired, context, expected }) => {
    expect(outcome(admit(trigger, fired, context))).toBe(expected);
  });
});
