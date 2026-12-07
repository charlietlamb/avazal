import { Connection } from "@avazal/schema/agents/connections/connection";
import { RunView } from "@avazal/schema/agents/runs/run";
import type { TriggerSkip } from "@avazal/schema/ambient/triggers/skip";
import { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Conversation, Member } from "@avazal/schema/chat/chat";
import { Schema } from "effect";

const VIEWER = "usr_ledger_charlie";
const WORKSPACE = "chws_ledger";
const CLAUDE = "acred_ledger_claude";
const REPOSITORY = "avazal/avazal";

const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const channel = (id: string, name: string) => ({
  id: `chcv_ledger_${id}`,
  workspaceId: WORKSPACE,
  externalId: `C0${id.toUpperCase()}`,
  kind: "channel",
  name,
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [],
  huddle: null,
  latestMessageAt: null,
});

const person = (id: string, name: string) => ({
  workspaceId: WORKSPACE,
  externalId: `U0${id.toUpperCase()}`,
  orgExternalId: null,
  kind: "person",
  name,
  displayName: name.split(" ")[0] ?? name,
  title: null,
  email: null,
  avatarUrl: null,
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const merged = {
  _tag: "Github",
  pullRequests: { _tag: "Only", values: ["merged"] },
  repositories: { _tag: "Any" },
  branches: { _tag: "Only", values: ["main"] },
};

const releases = channel("releases", "releases");
const support = channel("support", "support");

const trigger = (
  id: string,
  fields: Record<string, unknown> & { readonly sources: readonly unknown[] }
) => {
  const { sources, ...rest } = fields;
  return {
    id: `trg_ledger_${id}`,
    ownerId: VIEWER,
    scope: "personal",
    when: { sources, fitsPrompt: false },
    agent: { _tag: "Connected", connectionId: CLAUDE, targetId: REPOSITORY },
    routes: [{ _tag: "Me" }],
    sensitivity: "standard",
    enabled: true,
    paused: null,
    lastRunAt: null,
    suggested: false,
    ...rest,
  };
};

const run = (
  id: string,
  triggerId: string,
  fields: Record<string, unknown> & { readonly minutes: number }
) => {
  const { minutes, ...rest } = fields;
  return {
    id: `arun_ledger_${id}`,
    harness: "claude",
    connectionId: CLAUDE,
    access: "key",
    title: "Run",
    target: { id: REPOSITORY, label: REPOSITORY },
    state: "done",
    externalUrl: null,
    replyId: null,
    source: { _tag: "Direct" },
    bound: false,
    requesterId: VIEWER,
    triggerId: `trg_ledger_${triggerId}`,
    cause: "message",
    lastSeq: 0,
    createdAt: ago(minutes),
    updatedAt: ago(minutes - 3),
    ...rest,
  };
};

const delivered = (route: string, minutes: number, summary: string) => ({
  summary,
  failure: null,
  outputs: [],
  deliveries: [{ route, ok: true, reason: null, at: ago(minutes) }],
});

export const seedLedgerTriggers = () => ({
  credentials: Schema.decodeUnknownSync(Schema.Array(Connection))([
    {
      id: CLAUDE,
      provider: "anthropic",
      harness: "claude",
      access: { _tag: "Key", hint: "…4f2a" },
      label: "Claude Code",
      principal: "charlie@avazal.com",
      shared: true,
      mine: true,
      status: "ok",
      targets: [{ id: REPOSITORY, label: REPOSITORY }],
      createdAt: ago(60 * 24 * 7),
    },
  ]),
  channels: Schema.decodeUnknownSync(Schema.Array(Conversation))([
    releases,
    support,
    channel("eng", "eng"),
  ]),
  people: Schema.decodeUnknownSync(Schema.Array(Member))([
    person("charlie", "Charlie Lamb"),
    person("maya", "Maya Chen"),
    person("priya", "Priya Raman"),
    person("dan", "Dan Okafor"),
  ]),
  owners: new Map([[VIEWER, { name: "Charlie Lamb" }]]),
  viewer: VIEWER,
  triggers: Schema.decodeUnknownSync(Schema.Array(Trigger))([
    trigger("acme", {
      name: "Tell me when Acme's fix ships",
      sources: [merged],
      prompt:
        "When a pull request that fixes an Acme ticket merges to main, DM me so I can tell Maya it shipped.",
      lastRunAt: ago(42),
    }),
    trigger("changelog", {
      name: "Changelog on merge",
      scope: "team",
      sources: [merged],
      routes: [{ _tag: "Channel", conversationId: releases.id, mode: "post" }],
      prompt:
        "Add one line describing the change to the changelog thread in #releases.",
      lastRunAt: ago(18),
    }),
    trigger("escalations", {
      name: "Customer escalations",
      scope: "team",
      sources: [
        {
          _tag: "Message",
          conditions: [
            { fieldId: "priority", op: { _tag: "Is", values: ["urgent"] } },
          ],
        },
      ],
      routes: [{ _tag: "Thread", mode: "draft" }],
      prompt: "Find the chain this escalation belongs to and draft a reply.",
      lastRunAt: ago(95),
    }),
    trigger("digest", {
      name: "Friday ship digest",
      sources: [
        {
          _tag: "Schedule",
          days: ["friday"],
          at: "16:00",
          reads: [releases.id],
        },
      ],
      prompt: "Summarise what shipped this week and who it was for.",
      enabled: false,
    }),
  ]),
  runs: Schema.decodeUnknownSync(Schema.Array(RunView))([
    run("changelog1", "changelog", {
      minutes: 18,
      title: "avazal/web#1184 merged: Fix Acme SSO redirect",
      report: delivered("Channel", 15, "Added the SSO fix to the changelog"),
    }),
    run("acme1", "acme", {
      minutes: 42,
      title: "avazal/web#1184 merged: Fix Acme SSO redirect",
      report: delivered("Me", 39, "Told you Acme's SSO fix is on main"),
    }),
    run("escalations1", "escalations", {
      minutes: 95,
      title: "Checkout is down for EU users",
      state: "failed",
      report: {
        summary: null,
        failure: {
          reason: "The agent couldn't reach the repository",
          detail: null,
        },
        outputs: [],
        deliveries: [],
      },
    }),
    run("changelog0", "changelog", {
      minutes: 60 * 26,
      title: "avazal/api#412 merged: Retry webhook deliveries",
      report: delivered("Channel", 60 * 26 - 3, "Added webhook retries"),
    }),
  ]),
  skips: [] as TriggerSkip[],
});

export type LedgerTriggerSample = ReturnType<typeof seedLedgerTriggers>;
