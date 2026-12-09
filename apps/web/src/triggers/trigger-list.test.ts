import { describe, expect, test } from "bun:test";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TriggerSkip } from "@avazal/schema/ambient/triggers/skip";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { QueryClient } from "@tanstack/react-query";
import {
  justFired,
  ledgerTriggerGroups,
  titleState,
  triggerGroups,
  triggerState,
} from "@/triggers/trigger-list";
import {
  agentLine,
  fixLine,
  latestRuns,
  runDays,
  runEntries,
  runEntry,
  sentTo,
  skipEntry,
  statusLine,
  whenLabel,
} from "@/triggers/trigger-runs";
import { putSavedTrigger, triggersQuery } from "@/triggers/triggers-queries";
import { workspaceTriggers } from "@/triggers/workspace-triggers";

const TRIGGER_ID = "trg_a" as TriggerId;
const NOW = new Date("2026-11-29T12:00:00Z");

const trigger = (
  id: string,
  scope: Trigger["scope"],
  name: string,
  ownerId = "u_1"
): Trigger => ({
  id: `trg_${id}` as TriggerId,
  name,
  scope,
  ownerId,
  when: {
    sources: [
      {
        _tag: "Message",
        events: { _tag: "Any" },
        conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
      },
    ],
    fitsPrompt: false,
  },
  routes: [],
  agent: null,
  prompt: "Find it",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
});

const run = (overrides: Partial<RunView>): RunView =>
  ({
    id: "arun_1",
    harness: "claude",
    connectionId: null,
    access: "credits",
    title: "Fix it",
    target: null,
    state: "done",
    externalUrl: null,
    replyId: null,
    source: { _tag: "Direct" },
    bound: false,
    requesterId: "u_1",
    triggerId: TRIGGER_ID,
    cause: "message",
    lastSeq: 0,
    createdAt: new Date("2026-11-29T11:00:00Z"),
    updatedAt: new Date("2026-11-29T11:05:00Z"),
    ...overrides,
  }) as RunView;

const report = (overrides: Partial<NonNullable<RunView["report"]>>) => ({
  summary: null,
  failure: null,
  outputs: [],
  deliveries: [],
  ...overrides,
});

const skip = (overrides: Partial<TriggerSkip>): TriggerSkip => ({
  id: "skip_1",
  triggerId: TRIGGER_ID,
  reason: "hourly_limit",
  fired: { _tag: "Due", slot: NOW },
  wouldFireAt: null,
  at: new Date("2026-11-28T09:00:00Z"),
  ...overrides,
});

const TRIGGERS = [
  trigger("a", "team", "Bugs to Claude Code"),
  trigger("b", "personal", "Priya's asks", "u_2"),
  trigger("c", "team", "Feature specs", "u_2"),
];

describe("trigger list", () => {
  test("saving before fetching does not seed an incomplete trigger list", () => {
    const client = new QueryClient();
    const { queryKey } = triggersQuery(workspaceTriggers);
    const saved = trigger("d", "personal", "Follow up");

    putSavedTrigger(client, workspaceTriggers, saved);
    expect(client.getQueryData(queryKey)).toBeUndefined();

    client.setQueryData(queryKey, TRIGGERS);
    putSavedTrigger(client, workspaceTriggers, saved);
    expect(client.getQueryData(queryKey)).toEqual([...TRIGGERS, saved]);
  });

  test("groups team before just you", () => {
    expect(
      triggerGroups(TRIGGERS).map(({ rows, scope }) => [scope, rows.length])
    ).toEqual([
      ["team", 2],
      ["personal", 1],
    ]);
  });

  test("groups Ledger triggers personal before organization", () => {
    expect(
      ledgerTriggerGroups(TRIGGERS).map(({ rows, scope }) => [
        scope,
        rows.length,
      ])
    ).toEqual([
      ["personal", 1],
      ["team", 2],
    ]);
  });

  test("reads Suggested, Off or No runs yet before a run", () => {
    const off = { ...TRIGGERS[0], enabled: false };
    expect(triggerState({ ...off, suggested: true }, undefined).label).toBe(
      "Suggested"
    );
    expect(triggerState(off, undefined).label).toBe("Off");
    expect(triggerState(TRIGGERS[0], undefined).label).toBe("No runs yet");
  });

  test("shows the latest run's cause and status", () => {
    const failed = runEntry(
      run({
        state: "failed",
        report: report({
          failure: { reason: "Missing access", detail: "No Avazal access." },
        }),
      })
    );
    expect(triggerState(TRIGGERS[0], failed ?? undefined)).toMatchObject({
      label: "No Avazal access.",
      tone: "failed",
    });
  });

  test("only a recent run counts as just fired", () => {
    const entry = runEntry(run({})) ?? undefined;
    expect(justFired(entry, NOW)).toBe(false);
    expect(justFired(entry, new Date("2026-11-29T11:10:00Z"))).toBe(true);
  });
});

describe("trigger runs", () => {
  test("marks failed delivery as not delivered", () => {
    const entry = runEntry(
      run({
        report: report({
          deliveries: [
            { route: "Channel", ok: false, reason: "No access", at: NOW },
          ],
        }),
      })
    );
    expect(entry?.status).toBe("undelivered");
    expect(entry?.fix?.cause).toBe("No access");
  });

  test("a DM to the owner shows as delivered, with its in-app reason when Slack was skipped", () => {
    const dmOf = (reason: string | null) =>
      runEntry(
        run({
          report: report({
            summary: "Shipped billing v2",
            deliveries: [{ route: "Me", ok: true, reason, at: NOW }],
          }),
        })
      );
    expect(dmOf(null)).toMatchObject({
      status: "done",
      dm: "Sent as a Slack DM",
    });
    expect(dmOf("In your Avazal notifications")?.dm).toBe(
      "In your Avazal notifications"
    );
    expect(runEntry(run({}))?.dm).toBeNull();
  });

  test("a drafted failure says so in one line", () => {
    expect(
      fixLine({
        cause: "Avazal isn’t in #eng.",
        drafted: true,
        retryable: true,
      })
    ).toBe("Avazal isn’t in #eng · saved as draft");
  });

  test("skips explain the limit or the nearer level", () => {
    expect(skipEntry(skip({})).result).toBe("Hit the 6 an hour limit");
    expect(
      skipEntry(skip({ reason: "below_sensitivity", wouldFireAt: "relaxed" }))
        .result
    ).toBe("Close, would run at Relaxed");
  });

  test("merges runs and skips newest first and groups by day", () => {
    const entries = runEntries([run({})], [skip({})]);
    expect(entries.map(({ status }) => status)).toEqual(["done", "skipped"]);
    expect(latestRuns(entries).get(TRIGGER_ID)?.status).toBe("done");
    expect(runDays(entries, NOW).map(({ entries: day }) => day.length)).toEqual(
      [1, 1]
    );
  });
});

describe("run rows", () => {
  const entryOf = (overrides: Partial<RunView>) => {
    const entry = runEntry(run(overrides));
    if (entry === null) {
      throw new Error("expected a trigger run");
    }
    return entry;
  };

  test("show the model the run used, and a fallback", () => {
    expect(
      agentLine(entryOf({ model: { id: "claude-opus-5-5" } }))
    ).toMatchObject({ label: "Opus 5.5", fallbackFrom: null });
    expect(
      agentLine(
        entryOf({
          model: { id: "claude-sonnet-5-5", fallbackFrom: "claude-opus-4" },
        })
      )
    ).toMatchObject({ label: "Sonnet 5.5", fallbackFrom: "claude-opus-4" });
    expect(agentLine(entryOf({ harness: "devin" }))?.label).toBe("Devin");
    expect(agentLine(skipEntry(skip({})))).toBeNull();
  });

  test("say where the result went and how it ended", () => {
    const failed = entryOf({
      state: "failed",
      report: report({
        failure: { reason: "Timed out.", detail: null },
      }),
    });
    expect(sentTo(failed)).toBe("Not sent");
    expect(statusLine(failed)).toBe("Failed · timed out");
    const sent = entryOf({
      report: report({
        deliveries: [{ route: "Me", ok: true, reason: null, at: NOW }],
      }),
    });
    expect(sentTo(sent)).toBe("DM to you");
    expect(statusLine(sent)).toBe("Done");
  });

  test("time reads relative, then by day", () => {
    expect(whenLabel(new Date(NOW.getTime() - 20_000), NOW)).toBe("just now");
    expect(whenLabel(new Date(NOW.getTime() - 12 * 60_000), NOW)).toBe(
      "12m ago"
    );
  });

  test("the title row carries the pause and its reason", () => {
    const broken: Trigger = {
      ...trigger("a", "personal", "Digest"),
      paused: { reason: "key_broken", since: NOW, until: null },
    };
    expect(titleState(broken, undefined, "Claude Code", NOW)).toEqual({
      label: "Paused · Claude Code key stopped working",
      tone: "paused",
    });
    expect(
      titleState(trigger("a", "personal", "Digest"), undefined, "Codex", NOW)
        .label
    ).toBe("On · no runs yet");
  });
});
