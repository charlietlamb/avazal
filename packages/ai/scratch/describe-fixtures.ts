import { writeFileSync } from "node:fs";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type {
  Described,
  DescribedRoute,
} from "@avazal/schema/ambient/triggers/describe";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { Either, Option, Schema } from "effect";
import type { Directory } from "../src/domain/triggers/directory";
import { resolveDescribed } from "../src/domain/triggers/resolve-draft";

const ch = (slug: string, shared = false) => ({
  id: toConversationId(`chcv_${slug}`),
  name: slug,
  shared,
});
const list = (id: string, name: string, home: string) => ({
  id: toExternalId(id),
  name,
  conversationId: toConversationId(`chcv_${home}`),
});
const scripted: Connection = {
  id: Schema.decodeUnknownSync(AgentConnectionId)("acred_scripted"),
  harness: "fake",
  label: "Scripted",
  principal: "Scripted agent",
  provider: "avazal",
  access: { _tag: "Key", hint: "••••1234" },
  shared: false,
  mine: true,
  status: "ok",
  targets: [
    { id: "demo", label: "acme/demo" },
    { id: "docs", label: "acme/docs" },
  ],
  createdAt: new Date(0),
} as unknown as Connection;

const DIRECTORY: Directory = {
  channels: [
    ch("general"),
    ch("random"),
    ch("secret"),
    ch("acme-partner", true),
    ch("acme-outside", true),
  ],
  lists: [
    list("L_TODOS", "Todos", "general"),
    list("L_CHORES", "Chores", "general"),
    list("L_FEATURES", "Feature requests", "general"),
    list("L_PARTNER", "Partner asks", "acme-partner"),
  ],
  senders: [
    { id: "member:U0BOB", name: "Bob Baker" },
    { id: "member:U0ALICE", name: "Alice Archer" },
    { id: "org:T0PARTNER", name: "Acme" },
  ],
  keys: [scripted],
};

interface Case {
  readonly described: Described;
  readonly id: string;
  readonly persona: string;
  readonly text: string;
}

const msg = (
  fields: Omit<Extract<Described["when"], { kind: "message" }>, "kind">
) => ({ kind: "message", ...fields }) as const;
const thread = (mode: "draft" | "post" = "draft"): DescribedRoute => ({
  _tag: "Thread",
  mode,
});

const CASES: readonly Case[] = [
  {
    id: "T01",
    persona: "eng lead",
    text: "When someone reports a bug in #general, have Scripted draft a reply in the thread",
    described: {
      name: "Bugs in general",
      when: msg({ type: ["bug"], where: ["general"] }),
      agent: "Scripted",
      prompt: "Draft a reply asking for repro steps.",
      routes: [thread()],
    },
  },
  {
    id: "T02",
    persona: "support lead",
    text: "When a customer reports a bug, have Scripted post a quick acknowledgement in the thread",
    described: {
      name: "Customer bug ack",
      when: msg({ type: ["bug"], from: ["customers"] }),
      agent: "Scripted",
      prompt: "Acknowledge the bug and say we're looking.",
      routes: [thread("post")],
    },
  },
  {
    id: "T03",
    persona: "founder",
    text: "When anything urgent comes in, have Scripted DM me a summary",
    described: {
      name: "Urgent",
      when: msg({ priority: ["urgent"] }),
      agent: "Scripted",
      prompt: "Summarise it for me.",
      routes: [],
    },
  },
  {
    id: "T04",
    persona: "founder",
    text: "When someone DMs me a question, have Scripted draft an answer",
    described: {
      name: "DM questions",
      when: msg({ type: ["question"], where: ["DMs"] }),
      agent: "Scripted",
      prompt: "Draft an answer.",
      routes: [thread()],
    },
  },
  {
    id: "T05",
    persona: "founder",
    text: "Team trigger: when someone DMs me a question, draft an answer (switched to Team in the editor)",
    described: {
      name: "Team DM questions",
      when: msg({ type: ["question"], where: ["DMs"] }),
      agent: "Scripted",
      prompt: "Draft an answer.",
      routes: [thread()],
    },
  },
  {
    id: "T06",
    persona: "support lead",
    text: "When someone asks about billing in #acme-partner, have Scripted draft an answer",
    described: {
      name: "Partner billing questions",
      when: msg({
        type: ["question"],
        where: ["acme-partner"],
        about: ["billing"],
      }),
      agent: "Scripted",
      prompt: "Draft an answer using our billing docs.",
      routes: [thread()],
    },
  },
  {
    id: "T07",
    persona: "PM",
    text: "When a feature request comes in from a shared channel, have Scripted add it to our Feature requests list",
    described: {
      name: "Shared feature requests",
      when: msg({ type: ["feature_request"], where: ["Slack Connect"] }),
      agent: "Scripted",
      prompt: "Write a one-line title for the request.",
      routes: [{ _tag: "List", list: "Feature requests" }],
    },
  },
  {
    id: "T08",
    persona: "eng lead",
    text: "Fridays at 4, have Scripted post a summary of this week's bugs in #general to #general",
    described: {
      name: "Weekly bugs",
      when: {
        kind: "schedule",
        days: ["friday"],
        at: "16:00",
        reads: ["general"],
      },
      agent: "Scripted",
      prompt: "Summarise this week's bugs.",
      routes: [{ _tag: "Channel", channel: "general", mode: "post" }],
    },
  },
  {
    id: "T09",
    persona: "founder",
    text: "Every weekday at 9, have Scripted DM me what I missed",
    described: {
      name: "Morning catch-up",
      when: {
        kind: "schedule",
        days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
        at: "09:00",
      },
      agent: "Scripted",
      prompt: "Tell me what I missed.",
      routes: [],
    },
  },
  {
    id: "T10",
    persona: "eng lead",
    text: "When Bob posts in #general, have Scripted draft a reply",
    described: {
      name: "Bob in general",
      when: msg({ from: ["Bob"], where: ["general"] }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T11",
    persona: "eng lead",
    text: "When the deploy bot says a deploy failed in #general, have Scripted post the likely cause in the thread",
    described: {
      name: "Failed deploys",
      when: msg({ where: ["general"], about: ["deploy failed"] }),
      agent: "Scripted",
      prompt: "Find the likely cause and post it.",
      routes: [thread("post")],
    },
  },
  {
    id: "T12",
    persona: "eng lead",
    text: "When someone reports a bug anywhere except #secret, have Scripted draft a reply",
    described: {
      name: "Bugs except secret",
      when: msg({ type: ["bug"] }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T13",
    persona: "founder",
    text: "Only when Bob reports a billing bug in #general, have Scripted draft a reply. Be strict.",
    described: {
      name: "Bob billing bugs",
      when: msg({
        type: ["bug"],
        from: ["Bob"],
        where: ["general"],
        about: ["billing"],
      }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T14",
    persona: "founder",
    text: "When anyone in #secret mentions the Q4 numbers, have Scripted post a note in #general",
    described: {
      name: "Q4 numbers",
      when: msg({ where: ["secret"], about: ["Q4 numbers"] }),
      agent: "Scripted",
      prompt: "Post a note that Q4 numbers were discussed.",
      routes: [{ _tag: "Channel", channel: "general", mode: "post" }],
    },
  },
  {
    id: "T15",
    persona: "eng lead",
    text: "When a message in #general is about an open todo in Todos, have Scripted update its status",
    described: {
      name: "Todo status",
      when: msg({ where: ["general"], item: "Todos" }),
      agent: "Scripted",
      prompt: "Update its status to reflect this.",
      routes: [{ _tag: "List", list: "Todos", action: "update" }],
    },
  },
  {
    id: "T16",
    persona: "eng lead",
    text: "Same as Todo status but relaxed, and comment on the todo with what changed",
    described: {
      name: "Todo status relaxed",
      when: msg({ item: "Todos" }),
      agent: "Scripted",
      prompt: "Update its status to reflect this.",
      routes: [
        { _tag: "List", list: "Todos", action: "update", comment: true },
      ],
    },
  },
  {
    id: "T17",
    persona: "eng lead",
    text: "When a message is about a todo, update its status (no list named)",
    described: {
      name: "Todo status, no list",
      when: msg({ item: "todo" }),
      agent: "Scripted",
      prompt: "Update its status.",
      routes: [{ _tag: "List", list: "todo", action: "update" }],
    },
  },
  {
    id: "T18",
    persona: "ops",
    text: "When someone says a chore is done, have Scripted tick it off in Chores",
    described: {
      name: "Chores done",
      when: msg({ item: "Chores" }),
      agent: "Scripted",
      prompt: "Tick it off if it's done.",
      routes: [{ _tag: "List", list: "Chores", action: "update" }],
    },
  },
  {
    id: "T19",
    persona: "ops",
    text: "Update the Todos list when anyone posts in #general (model forgot when.item)",
    described: {
      name: "Todos from general",
      when: msg({ where: ["general"] }),
      agent: "Scripted",
      prompt: "Update the todo.",
      routes: [{ _tag: "List", list: "Todos", action: "update" }],
    },
  },
  {
    id: "T20",
    persona: "support lead",
    text: "When someone asks a question in #acme-partner, have Scripted draft an answer in #general for me to check",
    described: {
      name: "Partner Qs to general",
      when: msg({ type: ["question"], where: ["acme-partner"] }),
      agent: "Scripted",
      prompt: "Draft an answer.",
      routes: [{ _tag: "Channel", channel: "general", mode: "draft" }],
    },
  },
  {
    id: "T21",
    persona: "support lead",
    text: "When a bug is reported in #general, have Scripted post an update in #acme-partner",
    described: {
      name: "Bug to partner",
      when: msg({ type: ["bug"], where: ["general"] }),
      agent: "Scripted",
      prompt: "Post a heads-up for the partner.",
      routes: [{ _tag: "Channel", channel: "acme-partner", mode: "post" }],
    },
  },
  {
    id: "T22",
    persona: "eng lead",
    text: "When someone reports a bug in #general, draft a reply (Avazal agent)",
    described: {
      name: "Bugs (Avazal)",
      when: msg({ type: ["bug"], where: ["general"] }),
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T23",
    persona: "support lead",
    text: "When a message mentions a refund, reply to them in the thread",
    described: {
      name: "Refunds",
      when: msg({ about: ["refund"] }),
      agent: "Scripted",
      prompt: "Reply to them.",
      routes: [thread("draft")],
    },
  },
  {
    id: "T24",
    persona: "founder",
    text: "When an email from a customer mentions an invoice, draft a reply",
    described: {
      name: "Invoice emails",
      when: msg({ where: ["email"], from: ["customers"], about: ["invoice"] }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T25",
    persona: "support lead",
    text: "When a message is labelled escalation, have Scripted post in #general",
    described: {
      name: "Escalations",
      when: msg({ label: ["escalation"] }),
      agent: "Scripted",
      prompt: "Post a summary.",
      routes: [{ _tag: "Channel", channel: "general", mode: "post" }],
    },
  },
  {
    id: "T26",
    persona: "founder",
    text: "When Acme says anything, have Scripted add it to Partner asks",
    described: {
      name: "Acme asks",
      when: msg({ from: ["Acme"] }),
      agent: "Scripted",
      prompt: "Title the ask.",
      routes: [{ _tag: "List", list: "Partner asks" }],
    },
  },
  {
    id: "T27",
    persona: "eng lead",
    text: "When someone posts in #acme, draft a reply",
    described: {
      name: "Acme channel",
      when: msg({ where: ["acme"] }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T28",
    persona: "PM",
    text: "When a feature request comes in, add it to the list",
    described: {
      name: "Feature list",
      when: msg({ type: ["feature_request"] }),
      agent: "Scripted",
      prompt: "Title it.",
      routes: [{ _tag: "List", list: "list" }],
    },
  },
  {
    id: "T29",
    persona: "eng lead",
    text: "When a message is about a closed todo in Todos, reopen it",
    described: {
      name: "Reopen todos",
      when: msg({ item: "Todos" }),
      agent: "Scripted",
      prompt:
        "If the todo is done but the message says it broke again, set it back to To do.",
      routes: [{ _tag: "List", list: "Todos", action: "update" }],
    },
  },
  {
    id: "T30",
    persona: "founder",
    text: "Pricing, security, hiring or churn mentioned in #general: draft a reply (four separate triggers)",
    described: {
      name: "Pricing mentions",
      when: msg({ where: ["general"], about: ["pricing"] }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T31",
    persona: "eng lead",
    text: "When a bug is reported in #general and it's not from Bob, draft a reply",
    described: {
      name: "Bugs not from Bob",
      when: msg({ type: ["bug"], where: ["general"] }),
      agent: "Scripted",
      prompt: "Draft a reply.",
      routes: [thread()],
    },
  },
  {
    id: "T32",
    persona: "PM",
    text: "Every Monday at 9, add each open feature request to Feature requests",
    described: {
      name: "Monday feature sweep",
      when: {
        kind: "schedule",
        days: ["monday"],
        at: "09:00",
        reads: ["acme-partner"],
      },
      agent: "Scripted",
      prompt: "Add new feature requests.",
      routes: [{ _tag: "List", list: "Feature requests" }],
    },
  },
];

const out = CASES.map(({ id, persona, text, described }) => {
  const team = id === "T05";
  const resolved = resolveDescribed(described, {
    current: Option.none(),
    directory: DIRECTORY,
    text,
  });
  return Either.match(resolved, {
    onLeft: (clarify) => ({ id, persona, text, outcome: "Clarify", clarify }),
    onRight: ({ draft, notes }) => {
      const final: TriggerDraft = team ? { ...draft, scope: "team" } : draft;
      return { id, persona, text, outcome: "Drafted", notes, draft: final };
    },
  });
});

writeFileSync("/tmp/audit/drafts.json", JSON.stringify(out, null, 2));
for (const row of out) {
  console.log(
    `${row.id} ${row.outcome} ${JSON.stringify(row.outcome === "Drafted" ? { when: row.draft.when, routes: row.draft.routes, agent: row.draft.agent, scope: row.draft.scope, notes: row.notes } : row.clarify)}`
  );
}
