import { describe, expect, test } from "bun:test";
import {
  type LinkAssertion,
  type LinkRel,
  linkKey,
} from "../../src/links/link";
import type { LinkerResult } from "../../src/links/linker";
import { currentView, type LogRow, live } from "../../src/links/revise";
import { inputsOf, link } from "./inputs";

const message = "slack:T1/C1/100.000";
const pull = "github:alpha/api/pull/7";

const threadIn = (organizationId: string) =>
  inputsOf([
    {
      organizationId,
      type: "github.pull_request.opened",
      subject: pull,
      title: "Fix invoice export timeout for large accounts",
      minute: -10,
    },
    {
      organizationId,
      type: "slack.message.posted",
      subject: message,
      text: "Invoice export timeout for large accounts is back, see pull 7",
      data: { ts: "100.000" },
      minute: 0,
    },
  ]);

const human = (
  seq: number,
  fields: Pick<LinkAssertion, "organizationId" | "from" | "to"> &
    Partial<LinkAssertion>
): LogRow => {
  const assertion: LinkAssertion = {
    op: "assert",
    rel: "discusses",
    tier: "rejected",
    confidence: 0,
    method: "human",
    linkerVersion: "human",
    evidence: [],
    decidedBy: "per_charlie",
    ...fields,
  };
  return { seq, key: linkKey(assertion), assertion };
};

const confirmedIn = (organizationId: string, seq = 500) =>
  human(seq, {
    organizationId,
    from: message,
    to: pull,
    tier: "confirmed",
    confidence: 1,
  });

const priorOf = (...rows: LogRow[]) =>
  new Map(rows.map((row) => [`${row.seq}`, row]));

const workOf = (result: LinkerResult, subject: string) =>
  result.rows
    .filter(
      (row) => row.assertion.rel === "part_of" && row.assertion.from === subject
    )
    .map((row) => row.assertion.to);

const grouped = (result: LinkerResult, a: string, b: string) =>
  result.workItems.some(
    (item) => item.subjects.includes(a) && item.subjects.includes(b)
  );

const touchesPair = (result: LinkerResult, subjects: Map<string, string>) =>
  result.rows.filter(({ assertion }) => {
    const ends = new Set(
      [assertion.from, assertion.to].map((ref) => subjects.get(ref) ?? ref)
    );
    return ends.has(message) && ends.has(pull);
  });

describe("human rejection", () => {
  const thread = threadIn("org_a");
  const subjects = new Map(thread.map((input) => [input.id, input.subject]));

  test("the unrejected baseline groups the message with the pull request", async () => {
    const accepted = await link(thread, {
      prior: priorOf(confirmedIn("org_a")),
    });
    expect(grouped(accepted, message, pull)).toBe(true);
    expect(workOf(accepted, message)).toHaveLength(1);
  });

  for (const op of ["assert", "retract"] as const) {
    for (const rel of ["discusses", "refs"] as const satisfies LinkRel[]) {
      test(`a rejected ${rel} with op ${op} blocks every relation and membership on the pair`, async () => {
        const prior = priorOf(
          human(9, {
            organizationId: "org_a",
            from: message,
            to: pull,
            op,
            rel,
          })
        );
        const after = await link(thread, {
          prior: priorOf(confirmedIn("org_a"), ...prior.values()),
        });
        expect(touchesPair(after, subjects)).toEqual([]);
        expect(grouped(after, message, pull)).toBe(false);
        expect(workOf(after, message)).toEqual([]);
      });
    }
  }

  test("a direct part_of rejection is not regenerated", async () => {
    const accepted = await link(thread, {
      prior: priorOf(confirmedIn("org_a")),
    });
    const [work] = workOf(accepted, message);
    expect(work).toBeDefined();
    const prior = priorOf(
      confirmedIn("org_a"),
      ...accepted.rows.map((row, i) => ({ ...row, seq: i + 1 })),
      human(1000, {
        organizationId: "org_a",
        from: message,
        to: work ?? "",
        rel: "part_of",
        op: "retract",
      })
    );
    const after = await link(thread, { prior });
    expect(workOf(after, message)).not.toContain(work);
  });

  test("a rejection in one org leaves identical endpoints in another org alone", async () => {
    const rejection = human(9, {
      organizationId: "org_a",
      from: message,
      to: pull,
    });
    const machine = (organizationId: string, seq: number): LogRow => {
      const row = human(seq, {
        organizationId,
        from: message,
        to: pull,
        tier: "inferred",
        confidence: 0.9,
        method: "judge",
      });
      return { ...row, assertion: { ...row.assertion, decidedBy: undefined } };
    };
    const view = currentView([
      machine("org_a", 1),
      machine("org_b", 2),
      rejection,
    ]);
    expect(live(view).map(({ assertion }) => assertion.organizationId)).toEqual(
      ["org_b"]
    );

    const both = [...thread, ...threadIn("org_b")].map((input, i) => ({
      ...input,
      id: `evt_${(i + 1).toString(36).padStart(26, "0")}`,
      seq: i + 1,
    }));
    const after = await link(both, {
      prior: priorOf(
        confirmedIn("org_a"),
        confirmedIn("org_b", 501),
        rejection
      ),
    });
    const orgOf = (org: string) =>
      after.workItems.filter((item) => item.orgId === org);
    expect(
      orgOf("org_b").some(
        (item) =>
          item.subjects.includes(message) && item.subjects.includes(pull)
      )
    ).toBe(true);
    expect(
      orgOf("org_a").some(
        (item) =>
          item.subjects.includes(message) && item.subjects.includes(pull)
      )
    ).toBe(false);
  });
});
