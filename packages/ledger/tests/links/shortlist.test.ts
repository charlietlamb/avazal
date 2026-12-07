import { expect, test } from "bun:test";
import { askedOf, shortlist } from "../../src/links/judge/shortlist";
import type { WorkDoc } from "../../src/links/judge/work-doc";

const doc = (subject: string, title: string, lines: string[] = []) =>
  ({
    subject,
    kind: subject.startsWith("slack:") ? "thread" : "pull request",
    firstEvent: `evt_${subject}`,
    title,
    lines,
    people: new Set<string>(),
    first: 0,
    last: 0,
  }) satisfies WorkDoc;

const PR = "github:acme/app/pull/1418";

test("a bare #number in a thread shortlists the PR with that number", () => {
  const { ranked } = shortlist(
    doc("slack:C1:1.0", "#1418 is ready for review whenever"),
    [
      doc(PR, "Apply the discount before VAT on invoices"),
      doc("github:acme/app/pull/77", "Tidy the footer"),
    ],
    { cited: new Set(), size: 6 }
  );
  expect(ranked.map((row) => [row.doc.subject, row.cited])).toEqual([
    [PR, true],
  ]);
});

test("a number inside a URL path is not a bare citation", () => {
  const { ranked } = shortlist(
    doc("slack:C1:1.0", "see https://ci.example/run/1418 for logs"),
    [doc(PR, "Apply the discount before VAT on invoices")],
    { cited: new Set(), size: 6 }
  );
  expect(ranked).toEqual([]);
});

test("an empty shortlist still reports its best candidate's score", () => {
  const { ranked, best } = shortlist(
    doc("slack:C1:1.0", "the office plants need watering"),
    [doc(PR, "Apply the discount before VAT on invoices")],
    { cited: new Set(), size: 6 }
  );
  expect(ranked).toEqual([]);
  expect(best).toBeGreaterThan(0);
  expect(best).toBeLessThan(0.45);
});

test("a standing judged target is kept even when it falls off the shortlist", () => {
  const { ranked } = shortlist(
    doc("slack:C1:1.0", "the office plants need watering"),
    [doc(PR, "Apply the discount before VAT on invoices")],
    { cited: new Set(), kept: new Set([PR]), size: 6 }
  );
  expect(ranked.map((row) => row.doc.subject)).toEqual([PR]);
});

test("a standing target that is gone or no longer judgeable counts as asked", () => {
  const gone = "linear:ENG-1";
  const asked = askedOf([], new Set([PR, gone]), [
    doc(PR, "Apply the discount before VAT on invoices"),
  ]);
  expect([...asked]).toEqual([gone]);
});

test("words past the scored prefix do not shortlist a candidate", () => {
  const { ranked } = shortlist(
    doc("slack:C1:1.0", "the office plants need watering"),
    [
      doc(PR, "Apply the discount before VAT on invoices", [
        "ab ".repeat(1500),
        "the office plants need watering",
      ]),
    ],
    { cited: new Set(), size: 6 }
  );
  expect(ranked).toEqual([]);
});
