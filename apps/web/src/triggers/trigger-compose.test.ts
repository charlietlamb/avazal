import { describe, expect, test } from "bun:test";
import { resolvedLabel } from "@/triggers/trigger-compose";
import { newValues } from "@/triggers/trigger-draft";
import type { RouteNames } from "@/triggers/trigger-routes";
import type { WhenNames } from "@/triggers/when-labels";
import { NEW_SOURCE, withPicks } from "@/triggers/when-values";

const routes: RouteNames = {
  channel: (id) => id.replace("chcv_", ""),
  list: () => "Roadmap",
  owner: { pick: "Message me", pill: "DM you" },
};

const when: WhenNames = {
  channel: (id) => id.replace("chcv_", ""),
  person: (value) => value,
  repository: (id) => id.replace("repo_", ""),
};

const names = { routes, when };

const inShipped = withPicks(NEW_SOURCE.Message, "where", ["chcv_shipped"]);

const base = {
  ...newValues("personal"),
  routes: [{ _tag: "Me" as const }],
  when: { sources: [inShipped], fitsPrompt: false },
};

describe("what a trigger row says", () => {
  test("messages in a channel skip sensitivity", () => {
    expect(resolvedLabel(base, names)).toBe("Messages in #shipped · DM you");
  });

  test("fitting the prompt shows its sensitivity", () => {
    expect(
      resolvedLabel(
        { ...base, when: { ...base.when, fitsPrompt: true } },
        names
      )
    ).toBe("Messages in #shipped · DM you · Standard");
  });

  test("a stricter sensitivity shows without the fit check", () => {
    expect(resolvedLabel({ ...base, sensitivity: "strict" }, names)).toBe(
      "Messages in #shipped · DM you · Strict"
    );
  });

  test("combined sources read as a count", () => {
    expect(
      resolvedLabel(
        {
          ...base,
          when: { ...base.when, sources: [inShipped, NEW_SOURCE.Github] },
        },
        names
      )
    ).toBe("2 triggers · DM you");
  });

  test("a list row adds the agent", () => {
    expect(resolvedLabel(base, names, "Claude Code")).toBe(
      "Messages in #shipped · DM you · Claude Code"
    );
  });
});
