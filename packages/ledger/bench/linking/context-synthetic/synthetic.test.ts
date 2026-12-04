import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextInput } from "../approaches/context/context-input";
import { conversationOf } from "../approaches/context/conversation";
import { approachLeaks } from "../arena/isolation";
import { syntheticFixtures } from "./synthetic-fixture";
import { runSynthetic } from "./synthetic-run";
import { scoreSynthetic } from "./synthetic-score";

const identifier = /#\d+|github:|https?:/u;

test("synthetic chains keep dated observations, memberships and focals isolated as of each reply", () => {
  expect(syntheticFixtures).toHaveLength(150);
  expect(new Set(syntheticFixtures.map(({ focal }) => focal.id)).size).toBe(
    150
  );
  expect(new Set(syntheticFixtures.map(({ family }) => family)).size).toBe(10);
  for (const { family, focal, gold, view } of syntheticFixtures) {
    expect(
      view.events
        .filter((event) => event !== focal)
        .every(
          (event) =>
            event.organizationId === focal.organizationId &&
            event.occurredAt < focal.occurredAt
        )
    ).toBe(true);
    expect(
      view.events.filter(({ type }) => type.startsWith("slack.")).length
    ).toBeGreaterThanOrEqual(6);
    expect(focal.text).not.toMatch(identifier);
    const context = contextInput(view);
    expect(context.confirmed).toHaveLength(2);
    expect(
      context.confirmed.some(({ subject }) => subject === focal.subject)
    ).toBe(false);
    expect(context.events.some(({ subject }) => subject.endsWith("/104"))).toBe(
      false
    );
    expect(context.membership).toHaveLength(3);
    if (family === "multi-day-continuation") {
      expect(conversationOf(focal, view.events).extracts).not.toHaveLength(0);
      expect(conversationOf(focal, view.events).rolling).toHaveLength(0);
    }
    if (family === "explicit-switch") {
      expect(conversationOf(focal, view.events).extracts).toHaveLength(0);
    }
    if (family === "future-only") {
      expect(gold).toEqual({});
    }
  }
});

test("exact scores require the relation as well as the target, and never credit a work pick as exact", () => {
  const score = scoreSynthetic([
    {
      family: "test",
      gold: {
        work: "group",
        exact: { target: "sibling", relation: "discusses" },
      },
      decisions: [
        {
          level: "work",
          target: "group",
          relation: "part_of",
          confidence: 1,
          evidence: [],
        },
        {
          level: "exact",
          target: "sibling",
          relation: "mentions",
          confidence: 1,
          evidence: [],
        },
        {
          level: "exact",
          target: "group",
          relation: "discusses",
          confidence: 1,
          evidence: [],
        },
      ],
    },
  ]);
  expect(score.work).toMatchObject({ hits: 1, expected: 1, selected: 1 });
  expect(score.exact).toMatchObject({ hits: 0, expected: 1, selected: 2 });
});

test("the arena context approach cannot reach the synthetic harness or gold", () => {
  expect(approachLeaks("context")).toEqual([]);
});

test("the dev dry runner completes all variant repeats without spending", async () => {
  const outputRoot = mkdtempSync(join(tmpdir(), "synthetic-context-test-"));
  try {
    const result = await runSynthetic(syntheticFixtures, {
      dry: true,
      outputRoot,
    });
    expect(readdirSync(result.results)).toHaveLength(24);
    expect(result.datasetSha256).toBe(
      "033e38e26063555797a093c87c40e85087492ca709a3ff5006d3f72e2146a5ae"
    );
    expect(result.after).toEqual(result.before);
    await expect(
      runSynthetic(syntheticFixtures, { dry: true, outputRoot })
    ).rejects.toThrow("Refusing to overwrite");
  } finally {
    rmSync(outputRoot, { recursive: true, force: true });
  }
});
