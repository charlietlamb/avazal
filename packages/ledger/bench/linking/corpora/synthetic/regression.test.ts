import { expect, test } from "bun:test";
import { findMentions, textFields } from "../../../../src/links/mentions";
import { subjectKind } from "../../../../src/links/subject-kind";
import { worldOf } from "../../corpus";
import { makeRegressionCorpus } from "./regression";

const crossToolIdentifier = /\d|https?:|\b(?:sha|github|linear)\b/iu;
const dev = makeRegressionCorpus("dev");
const heldOut = makeRegressionCorpus("test");

test("regression splits are deterministic, disjoint, and chronologically ordered", () => {
  for (const set of [dev, heldOut]) {
    const split = set === dev ? "dev" : "test";
    expect(set).toEqual(makeRegressionCorpus(split));
    const dates = set.events.map(({ input }) => input.occurredAt);
    expect(dates).toEqual(dates.toSorted());
    expect(
      new Set(set.events.map(({ input }) => input.idempotencyKey)).size
    ).toBe(set.events.length);
    expect(set.workItems.every((item) => item.split === split)).toBe(true);
    expect(set.shared.every((entry) => entry.split === split)).toBe(true);
  }
  const keys = (set: typeof dev) =>
    new Set(
      [
        ...set.workItems.flatMap(({ category, id, subjects }) => [
          category,
          id,
          ...subjects,
        ]),
        ...set.events.flatMap(({ orgId, input }) => [
          orgId,
          input.subject,
          input.idempotencyKey,
          input.actor,
          input.text,
        ]),
      ].filter(Boolean)
    );
  expect(keys(dev).intersection(keys(heldOut)).size).toBe(0);
});

for (const set of [dev, heldOut]) {
  const { inputs, truth } = worldOf(set);

  test(`${set.name} has no cross-tool identifiers in Slack and preserves explicit negatives`, () => {
    for (const input of inputs.filter(
      ({ subject }) => subjectKind(subject) === "message"
    )) {
      expect(
        findMentions(textFields(input.title, input.text, input.data), false)
      ).toEqual([]);
      expect(input.text).not.toMatch(crossToolIdentifier);
      expect(input.refs).toEqual([]);
    }
    const negative = set.workItems.filter(
      ({ decoyKind }) => decoyKind === "off-topic-thread"
    );
    expect(negative.length).toBeGreaterThan(0);
    for (const item of negative) {
      expect(
        truth.links.some(({ source }) => item.subjects.includes(source))
      ).toBe(false);
    }
  });

  test(`${set.name} has exact labels with same-work and nearby wrong endpoints`, () => {
    const threadPr = truth.links.filter(({ cls }) => cls === "thread→pr");
    expect(threadPr.length).toBeGreaterThan(0);
    for (const { source, to, rel } of threadPr) {
      expect(truth.edge(source, rel, to)).toBe(true);
      const primary = inputs.find(({ subject }) => subject === to);
      const sameOrg = inputs.filter(
        ({ organizationId, type }) =>
          organizationId === primary?.organizationId &&
          type === "github.pull_request.opened"
      );
      const wrong = sameOrg.filter(
        ({ subject, occurredAt }) =>
          !truth.edge(source, rel, subject) &&
          occurredAt <=
            (inputs.find((entry) => entry.subject === source)?.occurredAt ?? "")
      );
      expect(wrong.some(({ subject }) => truth.sameItem(source, subject))).toBe(
        true
      );
      expect(
        wrong.some(({ subject }) => !truth.sameItem(source, subject))
      ).toBe(true);
      for (const pull of wrong) {
        expect(pull.subject.split("/pull/")[0]).toBe(to.split("/pull/")[0]);
        expect(
          Math.abs(
            Date.parse(pull.occurredAt) - Date.parse(primary?.occurredAt ?? "")
          )
        ).toBeLessThan(24 * 3_600_000);
      }
    }
  });

  test(`${set.name} deploy gold is shared, after its merge and before a same-area merge`, () => {
    const bySubject = Map.groupBy(inputs, ({ subject }) => subject);
    const touches = truth.links.filter(({ cls }) => cls === "touches");
    expect(touches.length).toBeGreaterThan(0);
    for (const { source, to, rel } of touches) {
      expect(rel).toBe(set === dev ? "ships" : "touches");
      const deploy = bySubject.get(source)?.[0];
      const deployAt = deploy?.occurredAt ?? "";
      const pull = bySubject.get(to) ?? [];
      expect(pull[0]?.type).toBe("github.pull_request.opened");
      expect(pull[1]?.type).toBe("github.pull_request.merged");
      expect(pull[1]?.occurredAt.localeCompare(deployAt)).toBe(-1);
      expect(truth.sameItem(source, to)).toBe(false);
      expect(truth.touches(source, to)).toBe(true);
      expect(deploy?.data?.sha).toBe(pull[1]?.data?.mergeCommitSha);
      expect(deploy?.data?.sha).toBeString();
      const reports = truth.links.filter(
        (link) => link.cls === "thread→pr" && link.to === to
      );
      expect(reports.length).toBe(1);
      for (const report of reports) {
        expect(set.exposedAt.get(report.source)).toBe(deployAt);
        const posted = bySubject.get(report.source)?.[0]?.occurredAt ?? "";
        expect(posted > deployAt).toBe(true);
        const followUp = truth.links.find(
          (link) => link.rel === "refs" && link.to === to
        );
        const opened = bySubject.get(followUp?.source ?? "")?.[0];
        expect(opened?.text).toContain(to.slice("github:".length));
        expect((opened?.occurredAt ?? "") > posted).toBe(true);
      }
      const sameRepo = inputs.filter(({ subject }) =>
        subject.startsWith(`${to.split("/pull/")[0]}/pull/`)
      );
      expect(
        sameRepo.some(
          (event) =>
            event.type.endsWith(".merged") && event.occurredAt > deployAt
        )
      ).toBe(true);
      expect(
        sameRepo.some(
          (event) =>
            event.type.endsWith(".closed") &&
            event.occurredAt < deployAt &&
            !sameRepo.some(
              (merge) =>
                merge.subject === event.subject &&
                merge.type.endsWith(".merged")
            )
        )
      ).toBe(true);
    }
  });
}
