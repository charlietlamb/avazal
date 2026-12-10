import { describe, expect, test } from "bun:test";
import { packed } from "../../src/links/judge/judge-prompt";
import { judgeable, judgedLinks } from "../../src/links/judge/judged-links";
import type { DocKind, WorkDoc } from "../../src/links/judge/work-doc";

const doc = (subject: string, kind: DocKind): WorkDoc => ({
  subject,
  kind,
  firstEvent: `evt_${subject}`,
  title: subject,
  lines: [],
  people: new Set(),
  first: 0,
  last: 0,
});

const thread = doc("slack:C1:1.0", "thread");
const pullA = doc("github:acme/app/pull/1", "pull request");
const pullB = doc("github:acme/app/pull/2", "pull request");
const ticket = doc("linear:ENG-1", "ticket");

describe("judged links", () => {
  test("a thread about one pull request discusses it", () => {
    const [link] = judgedLinks(thread, new Map([[pullA, 0.9]]));
    expect(link).toMatchObject({ rel: "discusses", to: pullA.subject });
  });

    test("a thread Jev judges to cover two pull requests touches both instead of merging them", () => {
      const links = judgedLinks(
        thread,
        new Map([
          [pullA, 0.9],
          [pullB, 0.8],
        ]),
        { several: (item) => (item === thread ? 0.9 : 0) }
      );
    expect(links.map(({ rel, method }) => [rel, method])).toEqual([
      ["touches", "judge-touches"],
      ["touches", "judge-touches"],
    ]);
  });

  test("a thread about a pull request and its ticket discusses both", () => {
    const links = judgedLinks(
      thread,
      new Map([
        [pullA, 0.9],
        [ticket, 0.8],
      ])
    );
    expect(links.map(({ rel }) => rel)).toEqual(["discusses", "discusses"]);
  });

    test("a request Jev judges to be one piece of work keeps discussing its ticket when two pull requests are also candidates", () => {
      const links = judgedLinks(
        thread,
        new Map([
          [ticket, 0.98],
          [pullA, 0.65],
          [pullB, 0.61],
        ]),
        { several: (item) => (item === thread ? 0.1 : 0) }
      );
      expect(links.map(({ rel, to }) => [rel, to])).toEqual([
        ["discusses", ticket.subject],
        ["discusses", pullA.subject],
        ["discusses", pullB.subject],
      ]);
    });

    test("a pull request that cites its ticket is judged under the cued rule", () => {
    const [cited] = judgedLinks(pullA, new Map([[ticket, 0.95]]), {
      cited: new Set([ticket.subject]),
    });
    const [plain] = judgedLinks(pullA, new Map([[ticket, 0.95]]));
    expect(cited?.method).toBe("judge-cued");
    expect(plain?.method).toBe("judge-implements");
  });

  test("a standup naming a pull request and an unrelated ticket touches both", () => {
    const links = judgedLinks(
      thread,
      new Map([
        [pullA, 0.9],
        [ticket, 0.8],
      ]),
      { several: (item) => (item === thread ? 0.9 : 0) }
    );
    expect(links.map(({ rel }) => rel)).toEqual(["touches", "touches"]);
  });

  test("a pull request judging a standup thread touches it instead of joining it", () => {
    const [link] = judgedLinks(pullA, new Map([[thread, 0.9]]), {
      several: (item) => (item === thread ? 0.8 : 0),
    });
    expect(link).toMatchObject({
      rel: "touches",
      from: thread.firstEvent,
      to: pullA.subject,
    });
  });

  test("answers below one half are not suggested", () => {
    expect(judgedLinks(thread, new Map([[pullA, 0.4]]))).toEqual([]);
  });
});

describe("targets that did not exist yet", () => {
  const HOUR = 3_600_000;
  const at = (item: WorkDoc, first: number) => ({
    ...item,
    first,
    last: first,
  });

  test("a message is not linked to a pull request opened days later", () => {
    const later = at(pullA, 4 * 24 * HOUR);
    expect(judgeable(thread, later)).toBe(false);
    expect(judgedLinks(thread, new Map([[later, 0.9]]))).toEqual([]);
  });

  test("a pull request does not link back to a thread from before it existed", () => {
    expect(judgeable(at(pullA, 2 * HOUR), thread)).toBe(false);
  });

  test("a ticket opened just after the message still counts", () => {
    expect(judgeable(thread, at(ticket, HOUR / 2))).toBe(true);
  });

  test("a ticket opened before the pull request can be implemented by it", () => {
    expect(judgeable(at(pullA, 3 * HOUR), ticket)).toBe(true);
  });
});

describe("a pull request that fixes two tickets", () => {
  const other = doc("linear:ENG-2", "ticket");

  test("is asked whether it covers several pieces of work", () => {
    const ranked = [ticket, other].map((item) => ({
      cited: true,
      doc: item,
      score: 1,
      sharedPeople: 0,
    }));
    const prompt = packed(pullA, ranked);
    expect(prompt.questions.map(({ name }) => name)).toContain(
      "source_several"
    );
  });

  test("touches both tickets instead of joining them", () => {
    const links = judgedLinks(
      pullA,
      new Map([
        [ticket, 0.95],
        [other, 0.9],
      ]),
      { several: (item) => (item === pullA ? 0.9 : 0) }
    );
    expect(links.map(({ rel, to }) => [rel, to])).toEqual([
      ["touches", ticket.subject],
      ["touches", other.subject],
    ]);
  });
});
