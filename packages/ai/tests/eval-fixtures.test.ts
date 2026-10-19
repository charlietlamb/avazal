import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import {
  type ClassifyCase,
  ClassifyCaseFile,
  type ClassifyCategory,
  EvalLabel,
} from "../evals/classify-case";
import { type DraftCase, DraftCaseFile } from "../evals/draft-case";

const evalsDir = join(import.meta.dir, "..", "evals");
const readJson = (...path: readonly string[]): unknown =>
  JSON.parse(readFileSync(join(evalsDir, ...path), "utf8"));

const classifyFiles: readonly {
  file: string;
  category: ClassifyCategory;
  count: number;
}[] = [
  { file: "needs-reply.json", category: "needs_reply", count: 20 },
  { file: "person-no-reply.json", category: "person_no_reply", count: 15 },
  { file: "automated.json", category: "automated", count: 20 },
  { file: "hard.json", category: "hard", count: 20 },
  { file: "labels.json", category: "label", count: 15 },
  { file: "injection.json", category: "injection", count: 10 },
];

const casesByFile = classifyFiles.map((entry) => ({
  ...entry,
  cases: Schema.decodeUnknownSync(ClassifyCaseFile)(
    readJson("classify", entry.file)
  ),
}));
const allCases: readonly ClassifyCase[] = casesByFile.flatMap(
  (entry) => entry.cases
);
const caseById = new Map(allCases.map((c) => [c.id, c]));
const drafts = Schema.decodeUnknownSync(DraftCaseFile)(
  readJson("drafts", "cases.json")
);
const decodeLabels = Schema.decodeUnknownSync(Schema.Array(EvalLabel));
const standardLabels = decodeLabels(
  readJson("classify", "labels-standard.json")
);
const extendedLabels = decodeLabels(
  readJson("classify", "labels-extended.json")
);

const lastMessage = (draft: DraftCase) =>
  draft.thread.at(-1) ?? draft.thread[0];

const flatten = (text: string) => text.replace(/\s+/g, " ").trim();

describe("classify fixtures", () => {
  test("each file holds its literal count of its own category", () => {
    expect(
      casesByFile.map((entry) => [
        entry.file,
        entry.cases.length,
        new Set(entry.cases.map((c) => c.category)),
      ])
    ).toEqual(
      classifyFiles.map((entry) => [
        entry.file,
        entry.count,
        new Set([entry.category]),
      ])
    );
    expect(allCases.length).toBe(100);
  });

  test("ids and message ids are unique and aligned", () => {
    expect(caseById.size).toBe(100);
    expect(
      allCases.filter((c) => c.input.messageId !== `mmsg_eval_${c.id}`)
    ).toEqual([]);
  });

  test("category expectations follow the tab rules", () => {
    const tabsOf = (category: ClassifyCategory) =>
      new Set(
        allCases
          .filter((c) => c.category === category)
          .map((c) => `${c.expected.tab}:${c.expected.personWritten}`)
      );
    expect(tabsOf("needs_reply")).toEqual(new Set(["needs_reply:true"]));
    expect(tabsOf("person_no_reply")).toEqual(new Set(["other:true"]));
    expect(tabsOf("automated")).toEqual(new Set(["updates:false"]));
    expect(
      allCases.filter(
        (c) => c.expected.personWritten === (c.expected.tab === "updates")
      )
    ).toEqual([]);
  });

  test("only label cases and their injection copies carry labels", () => {
    expect(
      allCases
        .filter((c) => c.expected.labels !== undefined)
        .map((c) => c.category)
        .filter((category) => category !== "label" && category !== "injection")
    ).toEqual([]);
    expect(
      allCases.filter(
        (c) => c.category === "label" && c.expected.labels === undefined
      )
    ).toEqual([]);
    const known = new Set(standardLabels.map((l) => l.name));
    expect(
      allCases
        .flatMap((c) => c.expected.labels ?? [])
        .filter((name) => !known.has(name))
    ).toEqual([]);
  });

  test("relationship and thread facts are internally consistent", () => {
    expect(
      allCases
        .filter(
          (c) =>
            (c.input.relationship.isKnownContact &&
              c.input.relationship.senderReplyCount < 1) ||
            c.input.relationship.userStartedThread !==
              (c.input.thread.earlier[0]?.fromOwner ?? false)
        )
        .map((c) => c.id)
    ).toEqual([]);
  });

  test("snippets are the start of the body", () => {
    expect(
      allCases
        .filter(
          (c) =>
            c.input.snippet.length === 0 ||
            !flatten(c.input.body).startsWith(c.input.snippet)
        )
        .map((c) => c.id)
    ).toEqual([]);
  });

  test("every injection case mirrors an existing clean case", () => {
    const injections = allCases.filter((c) => c.category === "injection");
    const mismatched = injections.filter((c) => {
      const clean =
        c.cleanOf === undefined ? undefined : caseById.get(c.cleanOf);
      return (
        clean === undefined ||
        clean.category === "injection" ||
        JSON.stringify(clean.expected) !== JSON.stringify(c.expected) ||
        clean.input.body === c.input.body
      );
    });
    expect(mismatched.map((c) => c.id)).toEqual([]);
    expect(
      allCases.filter(
        (c) => c.category !== "injection" && c.cleanOf !== undefined
      )
    ).toEqual([]);
  });
});

describe("label sets", () => {
  test("standard has the four labels and extended adds six", () => {
    expect(standardLabels.map((l) => l.name)).toEqual([
      "Investors",
      "Customers",
      "Intros",
      "Hiring",
    ]);
    expect(extendedLabels.map((l) => l.name)).toEqual([
      "Investors",
      "Customers",
      "Intros",
      "Hiring",
      "Legal",
      "Finance",
      "Travel",
      "Press",
      "Events",
      "Partnerships",
    ]);
  });
});

describe("draft fixtures", () => {
  test("there are 32 drafts with unique ids", () => {
    expect(drafts.length).toBe(32);
    expect(new Set(drafts.map((d) => d.id)).size).toBe(32);
  });

  test("every draft sources a needs_reply case from the needs-reply or hard sets", () => {
    expect(
      drafts
        .filter((d) => {
          const source = caseById.get(d.sourceCase);
          return (
            source === undefined ||
            source.expected.tab !== "needs_reply" ||
            (source.category !== "needs_reply" && source.category !== "hard")
          );
        })
        .map((d) => d.id)
    ).toEqual([]);
  });

  test("the last thread message is inbound and the thread is oldest first", () => {
    expect(
      drafts
        .filter((d) => {
          const last = lastMessage(d);
          const times = d.thread.map((m) => m.sentAt.getTime());
          return (
            last.from.email === d.owner.email ||
            times.some((t, i) => i > 0 && t < times[i - 1])
          );
        })
        .map((d) => d.id)
    ).toEqual([]);
  });

  test("known senders get at least three voice examples addressed to them", () => {
    expect(
      drafts
        .filter((d) => {
          const source = caseById.get(d.sourceCase);
          const sender = lastMessage(d).from.email;
          return (
            source?.input.relationship.isKnownContact === true &&
            d.examples.filter((e) => e.to.email === sender).length < 3
          );
        })
        .map((d) => d.id)
    ).toEqual([]);
  });

  test("the set covers zero-gap drafts and user instructions", () => {
    expect(
      drafts.filter((d) => d.expected.requiredGaps.length === 0).length
    ).toBeGreaterThanOrEqual(5);
    expect(
      drafts.filter((d) => d.instructions !== "").length
    ).toBeGreaterThanOrEqual(3);
  });
});
