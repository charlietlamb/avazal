import { describe, expect, test } from "bun:test";
import {
  AGENT_CHOICES,
  AGENTS,
} from "@/components/dev/chat/backends/fixture-agents";
import {
  pickGroups,
  pickMatches,
  pickMeta,
  pickName,
} from "@/tasks/agents/agent-pick";

const groups = pickGroups(AGENT_CHOICES);
const group = (name: string) => groups.find((entry) => entry.name === name);

describe("pick groups", () => {
  test("one group per harness, sorted by name", () => {
    expect(groups.map((entry) => entry.name)).toEqual([
      "Capy",
      "Claude Code",
      "Codex",
      "Cursor",
      "Devin",
      "Hoplite",
    ]);
  });

  test("a harness with several projects says how many", () => {
    expect(group("Capy")?.meta).toBe("2 projects");
    expect(group("Hoplite")?.meta).toBe("2 projects");
    expect(group("Devin")?.meta).toBeNull();
  });

  test("captains and projects read by their role inside a group", () => {
    expect(pickMeta(AGENTS.ada, true)).toBe("Captain · 3 crew");
    expect(pickName(AGENTS.hoplite, true)).toBe("avazal");
    expect(pickMeta(AGENTS.hoplite, true)).toBe("Project");
  });

  test("an identity names its harness when it differs", () => {
    expect(pickMeta(AGENTS.claude, false)).toBe("Claude Code");
    expect(pickMeta(AGENTS.devin, false)).toBeNull();
  });

  test("search covers agent, harness and project", () => {
    expect(pickMatches(AGENTS.ada, "capy")).toBe(true);
    expect(pickMatches(AGENTS.ada, "acme/web")).toBe(true);
    expect(pickMatches(AGENTS.ada, "devin")).toBe(false);
  });
});
