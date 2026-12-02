import { describe, expect, test } from "bun:test";
import { matchesFilter } from "@avazal/schema/filters/matches-filter";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import { FIXTURE_VIEWER } from "@/components/dev/chat/backends/fixture-agents";
import {
  AGENT_FIELD,
  AGENT_FIELD_TASKS,
} from "@/components/dev/todo-sheet/todo-agent-field";
import {
  TODO_SHEET_CONVERSATION,
  TODO_SHEET_FIELDS,
  TODO_SHEET_FILE,
  TODO_SHEET_MEMBERS,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import {
  groupByLevel,
  groupingLabel,
  parseGroupBy,
} from "@/tasks/agents/agent-group";
import { claimLine, historyLabel, prLabel } from "@/tasks/agents/agent-text";
import { keysOf } from "@/tasks/filters/field-keys";
import { taskFilterFields } from "@/tasks/filters/task-filter-fields";
import { applyView } from "@/tasks/views/apply-view";
import { effectiveView, viewTabsOf } from "@/tasks/views/list-views";

const SOURCE: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: TODO_SHEET_CONVERSATION,
    fileId: TODO_SHEET_FILE,
  },
  title: "Todo",
  fields: [...TODO_SHEET_FIELDS, AGENT_FIELD],
  tasks: AGENT_FIELD_TASKS,
  members: TODO_SHEET_MEMBERS,
  link: null,
  capabilities: { create: true, comments: "native" },
  views: [],
  defaultView: null,
};

const nameOf = (id: string) => id;

const grouped = (groupBy: string | null) => {
  const tabs = viewTabsOf(SOURCE);
  const tab = tabs.find((entry) => entry.id === "@all") ?? tabs[0];
  if (tab === undefined) {
    throw new Error("no tab");
  }
  return applyView({
    holds: new Map(),
    me: null,
    nameOf,
    search: "",
    source: SOURCE,
    tab,
    tabs,
    today: "2026-11-04",
    view: { ...effectiveView(tab, undefined), groupBy },
  }).groups.map((group) => [group.label, group.tasks.length, group.detail]);
};

const taskTitled = (title: string) =>
  AGENT_FIELD_TASKS.find((entry) =>
    JSON.stringify(entry.values.Title).includes(title)
  );

const keysTitled = (title: string) =>
  keysOf(taskTitled(title)?.values[AGENT_FIELD.id], AGENT_FIELD, nameOf);

const keyIds = (title: string) => keysTitled(title).map((key) => key.id);

describe("agent keys", () => {
  test("a captain claim keys by agent, harness, captain, project, state and person", () => {
    expect(keyIds("Triage the flaky checkout e2e")).toEqual([
      "agent:captain:acred_capy:captain_ada",
      "harness:capy",
      "captain:captain_ada",
      "project:acme/web",
      "state:needs_you",
      "via:user_priya",
    ]);
  });

  test("an identity claim has no captain or project key", () => {
    expect(keyIds("Fix CVE-2026-4411 in acme/web")).toEqual([
      "agent:identity:agid_claude",
      "harness:claude",
      "state:pr_open",
      "via:user_priya",
    ]);
  });

  test("an unclaimed item has no keys", () => {
    expect(keyIds("Re-send the November Northwind invoices")).toEqual([]);
  });
});

describe("agent grouping", () => {
  test("the group level rides in the grouping id", () => {
    const id = groupByLevel(AGENT_FIELD.id, "state");
    expect(parseGroupBy(id)).toEqual({
      fieldId: AGENT_FIELD.id,
      level: "state",
    });
    expect(parseGroupBy(AGENT_FIELD.id)).toEqual({
      fieldId: AGENT_FIELD.id,
      level: null,
    });
    expect(groupingLabel(AGENT_FIELD, id)).toBe("Agent · State");
  });

  test("by captain lists each agent with its harness and project, unclaimed last", () => {
    expect(grouped(groupByLevel(AGENT_FIELD.id, "captain"))).toEqual([
      ["Ada", 1, "Capy · acme/web"],
      ["Claude", 2, "Claude Code"],
      ["Codex", 1, null],
      ["Cursor", 1, null],
      ["Devin", 1, null],
      ["Hoplite", 1, "avazal"],
      ["No agent", 3, null],
    ]);
  });

  test("by harness, project and state", () => {
    expect(
      grouped(groupByLevel(AGENT_FIELD.id, "harness")).map(([label]) => label)
    ).toEqual([
      "Capy",
      "Claude Code",
      "Codex",
      "Cursor",
      "Devin",
      "Hoplite",
      "No agent",
    ]);
    expect(
      grouped(groupByLevel(AGENT_FIELD.id, "project")).map(([label]) => label)
    ).toEqual(["acme/web", "avazal", "No project"]);
    expect(
      grouped(groupByLevel(AGENT_FIELD.id, "state")).map(([label]) => label)
    ).toEqual([
      "Pending",
      "Working",
      "Needs you",
      "PR open",
      "Merged",
      "Failed",
      "Stale",
      "No agent",
    ]);
  });
});

describe("agent filter", () => {
  const fields = taskFilterFields(
    SOURCE,
    nameOf,
    null,
    [],
    FIXTURE_VIEWER.id
  ).filter((entry) => entry.id.startsWith(AGENT_FIELD.id));
  const valuesOf = (label: string) =>
    fields.find((entry) => entry.label === label)?.values("") ?? [];

  test("the Agent field splits into agent, state and project filters", () => {
    expect(fields.map((entry) => entry.label)).toEqual([
      "Agent",
      "Agent state",
      "Agent project",
    ]);
  });

  test("agent values nest projects and captains under their harness", () => {
    expect(valuesOf("Agent").map((value) => value.id)).toEqual([
      `via:${FIXTURE_VIEWER.id}`,
      "harness:capy",
      "project:acme/web",
      "captain:captain_ada",
      "harness:claude",
      "harness:codex",
      "harness:cursor",
      "harness:devin",
      "harness:hoplite",
      "project:avazal",
    ]);
    expect(valuesOf("Agent")[0]).toEqual({
      count: 2,
      id: `via:${FIXTURE_VIEWER.id}`,
      label: "Delegated by me",
    });
    expect(
      valuesOf("Agent")
        .filter((value) => value.depth === 1)
        .map((value) => value.detail)
    ).toEqual(["Project", "Captain", "Project"]);
  });

  test("state and project values list each once, in order", () => {
    expect(valuesOf("Agent state").map((value) => value.id)).toEqual([
      "state:pending",
      "state:working",
      "state:needs_you",
      "state:pr_open",
      "state:merged",
      "state:failed",
      "state:stale",
    ]);
    expect(valuesOf("Agent project").map((value) => value.label)).toEqual([
      "acme/web",
      "avazal",
    ]);
  });

  test("has no delegated option without a signed-in person", () => {
    expect(
      taskFilterFields(SOURCE, nameOf, null, [], null)
        .filter((entry) => entry.id.startsWith(AGENT_FIELD.id))
        .flatMap((entry) => entry.values(""))
        .some((value) => value.id.startsWith("via:"))
    ).toBe(false);
  });

  test("filtering by agent state narrows the view", () => {
    const tabs = viewTabsOf(SOURCE);
    const tab = tabs.find((entry) => entry.id === "@all") ?? tabs[0];
    if (tab === undefined) {
      throw new Error("no tab");
    }
    const applied = applyView({
      holds: new Map(),
      me: null,
      nameOf,
      search: "",
      source: SOURCE,
      tab,
      tabs,
      today: "2026-11-04",
      view: {
        ...effectiveView(tab, undefined),
        filters: [
          {
            fieldId: `${AGENT_FIELD.id}/state`,
            op: { _tag: "Is", values: ["state:merged"] },
          },
        ],
      },
    });
    expect(applied.ordered).toHaveLength(1);
  });

  test("matches an item by harness, state and delegation", () => {
    const keys = keysTitled("Bump Node to 24 across services");
    expect(matchesFilter({ _tag: "Is", values: ["harness:codex"] }, keys)).toBe(
      true
    );
    expect(matchesFilter({ _tag: "Is", values: ["state:merged"] }, keys)).toBe(
      true
    );
    expect(matchesFilter({ _tag: "Is", values: ["state:failed"] }, keys)).toBe(
      false
    );
    expect(
      matchesFilter({ _tag: "Is", values: [`via:${FIXTURE_VIEWER.id}`] }, keys)
    ).toBe(false);
    expect(matchesFilter({ _tag: "Empty" }, keys)).toBe(false);
  });
});

describe("agent text", () => {
  const claim = (title: string) => {
    const found = taskTitled(title)?.values[AGENT_FIELD.id];
    if (found?._tag !== "Agent") {
      throw new Error(`no claim on ${title}`);
    }
    return found.claim;
  };

  test("says where the link came from", () => {
    expect(claimLine(claim("Triage the flaky checkout e2e"))).toBe(
      "via Priya Raman · linked from run"
    );
    expect(claimLine(claim("Fix CVE-2026-4411 in acme/web"))).toBe(
      "Set by Claude via MCP · for Priya Raman"
    );
    expect(claimLine(claim("Write the 3.2 release notes"))).toBe(
      "Picked by Charlie Lamb"
    );
    expect(claimLine(claim("Install the Avazal bot in Slack"))).toBe(
      "via Priya Raman · Slack thread"
    );
  });

  test("names the pull request and the history", () => {
    expect(prLabel(claim("Fix CVE-2026-4411 in acme/web"))).toBe("#1486");
    expect(historyLabel(1)).toBe("History · 1 agent");
    expect(historyLabel(2)).toBe("History · 2 agents");
  });
});
