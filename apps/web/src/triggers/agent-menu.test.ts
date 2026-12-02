import { describe, expect, test } from "bun:test";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { AgentOption } from "@/agents/composer/agent-choices";
import { agentMenu, shownModel } from "@/triggers/agent-menu";

const option = (
  harness: AgentOption["harness"],
  name: string,
  shared: boolean
): AgentOption => ({
  access: { _tag: "Key", hint: "••••" },
  badge: "Key",
  harness,
  id: AgentConnectionId.make(`acred_${harness}_${shared}`),
  name,
  shared,
  targets: [],
});

const CLAUDE = option("claude", "Claude Code", false);
const DEVIN = option("devin", "Devin", true);
const AVAZAL = { _tag: "Avazal" } as const;

const rowsOf = (groups: ReturnType<typeof agentMenu>) =>
  groups.flatMap(({ rows }) => rows);

describe("agent menu", () => {
  test("groups models under their agent and checks the picked one", () => {
    const menu = agentMenu(
      [CLAUDE, DEVIN],
      {
        _tag: "Connected",
        connectionId: CLAUDE.id,
        targetId: null,
        model: "claude-opus-5-5",
      },
      "personal"
    );
    expect(menu[0]?.label).toBe("Claude Code");
    const picks = rowsOf(menu).flatMap((row) =>
      row._tag === "Pick" ? [[row.label, row.selected]] : []
    );
    expect(picks).toEqual([
      ["Opus 5.5", true],
      ["Sonnet 5.5", false],
      ["Haiku 5.5", false],
      ["Devin", false],
    ]);
    expect(
      rowsOf(menu).flatMap((row) =>
        row._tag === "Connect" ? [row.harness] : []
      )
    ).toEqual(["codex", "cursor", "capy"]);
  });

  test("team triggers grey out personal keys", () => {
    const rows = rowsOf(agentMenu([CLAUDE, DEVIN], AVAZAL, "team"));
    expect(
      rows.flatMap((row) => (row._tag === "Personal" ? [row.option.name] : []))
    ).toEqual(["Claude Code"]);
    expect(
      rows.some((row) => row._tag === "Pick" && row.label === "Opus 5.5")
    ).toBe(false);
  });

  test("with nothing connected every agent offers Connect", () => {
    const [group] = agentMenu([], AVAZAL, "personal");
    expect(group?.rows.every((row) => row._tag === "Connect")).toBe(true);
  });

  test("an unknown model shows the agent default", () => {
    expect(
      shownModel("claude", {
        _tag: "Connected",
        connectionId: CLAUDE.id,
        targetId: null,
        model: "claude-opus-4",
      })
    ).toBe("Sonnet 5.5");
    expect(shownModel("devin", AVAZAL)).toBeNull();
  });
});
