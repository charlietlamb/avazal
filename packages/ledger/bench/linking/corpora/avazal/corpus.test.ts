import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { EventInput } from "../../../../src/event";
import { avazalCorpus } from "./corpus";
import { prSubject } from "./events";
import { loadSnapshot } from "./snapshot";
import { strippableBranch, strippableTitle } from "./strip";

const snapshot = loadSnapshot();
const prs = new Map(snapshot.pullRequests.map((pr) => [pr.number, pr]));
const decode = Schema.decodeUnknownSync(EventInput);
const variants = [
  avazalCorpus(),
  avazalCorpus({ threadReplies: true }),
] as const;
const sourceNumber = (workItem: string) => Number(workItem.split("-").at(-1));
const targetNumber = (subject: string) => Number(subject.split("/").at(-1));

describe.each(variants)("avazal corpus $name", (corpus) => {
  const byKey = new Map(corpus.events.map((e) => [e.input.idempotencyKey, e]));
  const subjects = new Set(corpus.events.map((e) => e.input.subject));
  const linked = corpus.workItems.filter(
    ({ category }) => category !== "singleton"
  );

  test("every event decodes and keys are unique", () => {
    for (const { input } of corpus.events) {
      expect(() => decode(input)).not.toThrow();
      expect(input.refs).toEqual([]);
    }
    expect(byKey.size).toBe(corpus.events.length);
  });

  test("every link and work item endpoint exists", () => {
    for (const link of corpus.links) {
      expect(byKey.has(link.from)).toBe(true);
      expect(subjects.has(link.to)).toBe(true);
    }
    for (const item of corpus.workItems) {
      expect(item.events.every((key) => byKey.has(key))).toBe(true);
    }
  });

  test("source text no longer names its targets", () => {
    for (const item of linked) {
      const text = item.events
        .filter((key) => byKey.get(key)?.source === "slack")
        .map((key) => byKey.get(key)?.input.text ?? "")
        .join("\n");
      const targets = corpus.links
        .filter(({ workItem }) => workItem === item.id)
        .map(({ to }) => prs.get(targetNumber(to)));
      expect(targets.length).toBeGreaterThan(0);
      for (const target of targets) {
        expect(target).toBeDefined();
        expect(text).not.toMatch(new RegExp(`#${target?.number}(?!\\d)`, "u"));
        expect(text).not.toMatch(
          new RegExp(`/(?:pull|issues)/${target?.number}(?!\\d)`, "u")
        );
        if (target && strippableBranch(target.headRef)) {
          expect(text).not.toContain(target.headRef);
        }
        if (target && strippableTitle(target.title)) {
          expect(text).not.toContain(target.title);
        }
      }
    }
  });

  test("dev and test sources are disjoint by time", () => {
    const rootTimes = (split: string) =>
      linked
        .filter((item) => item.split === split)
        .map((item) => {
          const root = byKey.get(item.events[0] ?? "");
          return Date.parse(root?.input.occurredAt ?? "");
        });
    expect(Math.max(...rootTimes("dev"))).toBeLessThan(
      Math.min(...rootTimes("test"))
    );
  });

  test("no source pull request remains as an event", () => {
    for (const item of linked) {
      const number = sourceNumber(item.id);
      expect(subjects.has(prSubject(number))).toBe(false);
      expect(item.subjects.some((s) => s === prSubject(number))).toBe(false);
    }
  });

  test("every event belongs to exactly one work item", () => {
    const owned = corpus.workItems.flatMap(({ events }) => events);
    expect(new Set(owned).size).toBe(owned.length);
    expect(new Set(owned)).toEqual(new Set(byKey.keys()));
  });
});
