import { describe, expect, test } from "bun:test";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type ScheduleWhen,
  type Trigger,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import {
  scheduleDraft,
  triggerDraft,
} from "../src/services/dispatch/trigger-packet";

const agent = {
  connectionId: "acred_a" as AgentConnectionId,
  targetId: "demo",
};

const trigger: Trigger = {
  id: TriggerId.make("trg_a"),
  name: "Support bugs",
  scope: "team",
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  routes: [],
  agent: { _tag: "Connected", ...agent },
  prompt: "Find the cause and open a draft PR.",
  ownerId: "u_owner",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
};

const said = (id: string, text: string, deleted = false): ChatMessage => ({
  conversationId: ConversationId.make("chcv_support"),
  id: ExternalId.make(id),
  sentAt: new Date(0),
  author: {
    _tag: "App",
    name: id === "root" ? "Sentry" : "Bot",
    appId: ExternalId.make(`A_${id}`),
    memberId: null,
    iconUrl: null,
    iconEmoji: null,
  },
  kind: "message",
  system: null,
  content: plainRichText(text),
  attachments: [],
  thread:
    id === "root"
      ? null
      : ({ rootId: ExternalId.make("root") } as ChatMessage["thread"]),
  files: [],
  reactions: [],
  pinned: false,
  editedAt: null,
  restricted: null,
  deletedAt: deleted ? new Date(0) : null,
});

describe("triggerDraft", () => {
  const root = said("root", "Checkout fails for EU cards");
  const reply = said("r1", "Started after the deploy");
  const draft = triggerDraft(
    trigger,
    agent,
    { root, replies: [reply, said("r2", "gone", true)], members: [] },
    reply
  );

  test("leads with the plain prompt, then the read-only note and the thread", () => {
    expect(draft.prompt.startsWith(trigger.prompt)).toBe(true);
    expect(draft.prompt).toContain("nobody is watching it live");
    expect(draft.prompt).toContain("Sentry:\nCheckout fails for EU cards");
    expect(draft.prompt).toContain("Bot:\nStarted after the deploy");
    expect(draft.prompt).not.toContain("gone");
  });

  test("points the run at the matched message in its thread", () => {
    expect(draft).toMatchObject({
      ...agent,
      title: "Started after the deploy",
      bound: false,
      source: {
        _tag: "ChatThread",
        conversationId: root.conversationId,
        threadRootId: root.id,
        messageId: reply.id,
        author: reply.author,
      },
    });
  });

  test("a Message me trigger tells the agent its reply is sent, not drafted", () => {
    const prompt = triggerDraft(
      { ...trigger, routes: [{ _tag: "Me" }] },
      agent,
      { root, replies: [reply], members: [] },
      reply
    ).prompt;
    expect(prompt).toContain(
      "Avazal delivers your final reply for you: it is sent to the trigger's owner as a direct message."
    );
    expect(prompt).toContain("not a draft, and don't ask whether to send it");
    expect(prompt).not.toContain("draft replies instead of sending them");
  });

  test("a trigger with no routes promises no delivery", () => {
    expect(draft.prompt).not.toContain("Avazal delivers");
  });

  test("falls back to the trigger name for a message with no text", () => {
    const blank = said("r3", " ");
    expect(
      triggerDraft(
        trigger,
        agent,
        { root, replies: [blank], members: [] },
        blank
      ).title
    ).toBe("Support bugs");
  });
});

describe("SC-24: scheduleDraft", () => {
  const window = {
    since: new Date("2026-11-27T09:00:00Z"),
    until: new Date("2026-11-30T09:00:00Z"),
  };
  const schedule = (count: number): ScheduleWhen => ({
    _tag: "Schedule",
    days: ["monday"],
    at: "09:00",
    reads: Array.from({ length: count }, (_, index) =>
      ConversationId.make(`chcv_${index}`)
    ),
  });
  const when = (count: number) => whenOf(schedule(count));

  test("with no reads it names no channels and covers the slot window", () => {
    const draft = scheduleDraft({ ...trigger, when: when(0) }, agent, window);
    expect(draft.prompt.startsWith(trigger.prompt)).toBe(true);
    expect(draft.prompt).toContain("nobody is watching it live");
    expect(draft.prompt).toContain(
      "2026-11-27T09:00:00.000Z to 2026-11-30T09:00:00.000Z"
    );
    expect(draft.prompt).not.toContain("these channels");
    expect(draft.prompt).toContain("nothing to read");
    expect(draft).toMatchObject({
      title: "Support bugs",
      source: { _tag: "Direct" },
      bound: false,
    });
  });

  test("with no reads it reads only the channels it reports to", () => {
    const eng = ConversationId.make("chcv_eng");
    const draft = scheduleDraft(
      {
        ...trigger,
        when: when(0),
        routes: [{ _tag: "Channel", conversationId: eng, mode: "draft" }],
      },
      agent,
      window
    );
    expect(draft.prompt).toContain(`Read only these channels: ${eng}.`);
  });

  test("with 50 reads it lists exactly those channels", () => {
    const reads = schedule(50);
    const draft = scheduleDraft(
      { ...trigger, when: whenOf(reads) },
      agent,
      window
    );
    expect(draft.prompt).toContain(
      `Read only these channels: ${reads.reads.join(", ")}.`
    );
    expect(draft.prompt.split("chcv_").length - 1).toBe(50);
  });
});
