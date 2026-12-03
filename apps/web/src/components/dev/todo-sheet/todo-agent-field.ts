import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { AgentClaim, PastClaim } from "@avazal/schema/tasks/agent-claim";
import type { Task } from "@avazal/schema/tasks/tasks";
import { DateTime } from "effect";
import {
  AGENTS,
  CLAUDE,
  FIXTURE_PRIYA,
  FIXTURE_VIEWER,
  fixtureClaim,
} from "@/components/dev/chat/backends/fixture-agents";
import { fixtureTodoField } from "@/components/dev/chat/backends/fixture-fields";
import {
  type SheetItem,
  TODO_SHEET_TODAY,
  tasksOf,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";

export const AGENT_FIELD = fixtureTodoField(
  "b3e9d4a1-4f2c-4e77-8c13-2a9f6d1e5b33",
  { name: "Agent", kind: "agent", multi: false, options: [], showIn: "all" }
);

const HOUR_MS = 3_600_000;

const ago = (hours: number) =>
  DateTime.unsafeMake(TODO_SHEET_TODAY.getTime() - hours * HOUR_MS);

const run = (name: string) => AgentRunId.make(`arun_${name}`);

const link = (number: number) => ({
  label: `#${number}`,
  url: `https://github.com/acme/web/pull/${number}`,
});

const past = (choice: keyof typeof AGENTS, hours: number): PastClaim => ({
  agent: AGENTS[choice].agent,
  profile: AGENTS[choice].profile,
  since: ago(hours + 6),
  endedAt: ago(hours),
});

const longCaptainName = "MarinaPapadopoulosInfrastructureCaptain";

const claims: Readonly<Record<number, AgentClaim>> = {
  1: fixtureClaim(AGENTS.devin, {
    heartbeatAt: ago(0.1),
    linkedFrom: "run",
    runId: run("webhook"),
    since: ago(2),
    state: "working",
  }),
  2: fixtureClaim(CLAUDE, {
    heartbeatAt: ago(0.5),
    linkedFrom: "mcp",
    links: [link(1486)],
    since: ago(5),
    state: "pr_open",
    via: FIXTURE_PRIYA,
  }),
  3: fixtureClaim(AGENTS.ada, {
    heartbeatAt: ago(0.2),
    history: [past("devin", 30), past("codex", 52)],
    linkedFrom: "run",
    runId: run("checkout"),
    since: ago(3),
    state: "needs_you",
    via: FIXTURE_PRIYA,
  }),
  4: fixtureClaim(AGENTS.codex, {
    linkedFrom: "run",
    links: [link(1480)],
    runId: run("node"),
    since: ago(40),
    state: "merged",
    via: FIXTURE_PRIYA,
  }),
  5: fixtureClaim(AGENTS.cursor, {
    linkedFrom: "run",
    runId: run("keys"),
    since: ago(20),
    state: "failed",
    via: FIXTURE_PRIYA,
  }),
  6: fixtureClaim(CLAUDE, { since: ago(1), via: FIXTURE_VIEWER }),
  7: fixtureClaim(AGENTS.hoplite, {
    heartbeatAt: ago(6),
    linkedFrom: "slack_thread",
    since: ago(8),
    state: "stale",
    via: FIXTURE_PRIYA,
  }),
};

const cardEdgeClaims: Readonly<Record<number, AgentClaim>> = {
  9: fixtureClaim(AGENTS.ada, {
    profile: { ...AGENTS.ada.profile, name: longCaptainName },
    target: {
      id: "long-project",
      label: "infrastructure/release-validation-and-automation",
    },
    since: ago(1),
    informDelivery: "unconfirmed",
  }),
  10: fixtureClaim(CLAUDE, {
    profile: { name: " ", harness: null, picture: null, captain: null },
    informDelivery: "delivered",
    informedAt: ago(0.5),
    target: null,
    since: ago(1),
    via: null,
  }),
};

const ROWS: readonly SheetItem[] = [
  { id: 1, title: "Webhook retries fire twice for refunds", who: ["charlie"] },
  { id: 2, title: "Fix CVE-2026-4411 in acme/web", who: ["charlie"] },
  { id: 3, title: "Triage the flaky checkout e2e", who: ["charlie"] },
  { id: 4, title: "Bump Node to 24 across services", who: ["charlie"] },
  { id: 5, title: "Rotate the deploy keys", who: ["charlie"] },
  { id: 6, title: "Write the 3.2 release notes", who: ["charlie"] },
  { id: 7, title: "Install the Avazal bot in Slack", who: ["charlie"] },
  {
    id: 8,
    title: "Re-send the November Northwind invoices",
    who: ["charlie"],
  },
  { id: 9, title: "Archive the Q3 contracts", who: ["charlie"] },
  { id: 10, title: "Update the pricing page screenshots", who: ["charlie"] },
];

const withClaims = (values: Readonly<Record<number, AgentClaim>>) =>
  tasksOf(ROWS).map((task, index): Task => {
    const claim = values[ROWS.length - index];
    return claim === undefined
      ? task
      : {
          ...task,
          values: {
            ...task.values,
            [AGENT_FIELD.id]: { _tag: "Agent", claim },
          },
        };
  });

export const AGENT_FIELD_TASKS = withClaims(claims);

export const AGENT_CARD_TASKS = withClaims({ ...claims, ...cardEdgeClaims });
