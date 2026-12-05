import { describe, expect, test } from "bun:test";
import { asOfStreams, bytesDigest, packetBytes } from "./blind-packets";
import type { Label } from "./label";
import {
  applyReview,
  type Blind,
  type Decision,
  decodeBlinds,
  REPLY_GUIDE_PENDING,
} from "./review";

describe("review", () => {
  const label: Label = {
    focal: "slack-1",
    stratum: "chat-free",
    cluster: "c",
    verdict: "link",
    links: [
      { to: "github:x/pull/1", rel: "discusses" },
      { to: "github:x/pull/2", rel: "discusses" },
    ],
    source: "generator",
    confidence: 0.8,
    status: "gold",
  };
  const blind = (
    targets: Blind["targets"],
    model = "claude-a",
    family: Blind["family"] = "anthropic",
    packet = "p1"
  ): Blind => ({
    focal: "slack-1",
    verdict: "link",
    targets,
    model,
    family,
    packet,
  });
  const claude = blind(label.links);
  const gpt = blind(label.links, "gpt-a", "openai");
  const visible = () => true;
  const digests = new Map([["slack-1", new Set(["p1"])]]);
  const review = (
    blinds: readonly Blind[],
    decisions: readonly Decision[] = [],
    labels: readonly Label[] = [label]
  ) => applyReview(labels, blinds, decisions, visible, digests);

  test("two families agreeing on a current packet make a generator label gold", () => {
    const [out] = review([claude, gpt]);
    expect(out?.status).toBe("gold");
    expect(out?.source).toBe("generator+llm");
  });

  test("duplicate blind targets do not count as agreement", () => {
    const [out] = review([
      blind([
        { to: "github:x/pull/1", rel: "discusses" },
        { to: "github:x/pull/1", rel: "discusses" },
      ]),
    ]);
    expect(out?.status).toBe("disputed");
  });

  test("agreement needs the exact relation", () => {
    const touches = label.links.map(({ to }) => ({
      to,
      rel: "touches" as const,
    }));
    const [out] = review([blind(touches), blind(touches, "gpt-a", "openai")]);
    expect(out?.status).toBe("disputed");
  });

  test("a PR focal is judged on its ticket edges only", () => {
    const pr: Label = {
      ...label,
      focal: "pr-7-opened",
      stratum: "pr-free",
      links: [
        { to: "github:x/commit/a", rel: "contains" },
        { to: "linear:AVZ-1", rel: "implements" },
      ],
    };
    const prDigests = new Map([["pr-7-opened", new Set(["p1"])]]);
    const run = (targets: Blind["targets"], verdict: Blind["verdict"]) =>
      applyReview(
        [pr],
        [
          { ...blind(targets), verdict, focal: "pr-7-opened" },
          {
            ...blind(targets, "gpt-a", "openai"),
            verdict,
            focal: "pr-7-opened",
          },
        ],
        [],
        visible,
        prDigests
      )[0];
    expect(
      run([{ to: "linear:AVZ-1", rel: "implements" }], "link")?.status
    ).toBe("gold");
    expect(run([], "none")?.status).toBe("disputed");
  });

  test("two blinds from the same family are not gold", () => {
    const [out] = review([claude, blind(label.links, "claude-b")]);
    expect(out?.status).toBe("disputed");
  });

  test("a single family with no second is not gold", () => {
    const [out] = review([claude]);
    expect(out?.status).toBe("disputed");
  });

  test("agreeing families on a packet that is no longer current are stale", () => {
    const [out] = review([
      blind(label.links, "claude-a", "anthropic", "old"),
      blind(label.links, "gpt-a", "openai", "old"),
    ]);
    expect(out?.status).toBe("disputed");
    expect(out?.note).toContain("2 stale or unbound");
    expect(out?.note).toContain(
      "stale: claude-a on packet old, gpt-a on packet old; current packet p1; pending blind relabel"
    );
  });

  describe("a reply", () => {
    const replies = new Set(["slack-1"]);
    const v2 = (made: Blind): Blind => ({ ...made, guide: "v2" });
    const run = (
      blinds: readonly Blind[],
      decisions: readonly Decision[] = []
    ) => applyReview([label], blinds, decisions, visible, digests, replies)[0];
    const pending = (blinds: readonly Blind[]) => {
      const out = run(blinds);
      expect(out?.status).toBe("disputed");
      expect(out?.note).toContain(REPLY_GUIDE_PENDING);
    };

    test("agreed under guide v1 only is disputed and pending, while the same labels make a root gold", () => {
      pending([claude, gpt]);
      expect(review([claude, gpt])[0]).toMatchObject({ status: "gold" });
      expect(review([claude, gpt])[0]?.note).toBeUndefined();
    });

    test("with one guide-v2 label stays disputed and pending, whatever guide-v1 labels sit beside it", () => {
      pending([v2(claude)]);
      pending([v2(claude), gpt]);
      pending([claude, v2(gpt)]);
      pending([v2(claude), v2(blind(label.links, "claude-b"))]);
      pending([v2(claude), v2(blind(label.links, "gpt-a", "openai", "old"))]);
    });

    test("is gold and no longer pending once two families label it under guide v2 on one current packet", () => {
      const out = run([v2(claude), v2(gpt)]);
      expect(out?.status).toBe("gold");
      expect(out?.note).toBeUndefined();
    });

    test("is not disputed by a guide-v1 label that disagrees with two agreeing guide-v2 labels", () => {
      const out = run([v2(claude), v2(gpt), blind([], "gemini-a", "google")]);
      expect(out?.status).toBe("gold");
      expect(out?.note).toBeUndefined();
    });

    test("is disputed without the pending mark when the two guide-v2 labels disagree", () => {
      const out = run([v2(claude), v2(blind([], "gpt-a", "openai"))]);
      expect(out?.status).toBe("disputed");
      expect(out?.note).not.toContain(REPLY_GUIDE_PENDING);
    });

    test("cannot be adjudicated from guide-v1 labels", () => {
      const decision: Decision = {
        focal: "slack-1",
        verdict: "none",
        links: [],
        by: "c",
        resolves: [
          { model: "claude-a", packet: "p1" },
          { model: "gpt-a", packet: "p1" },
        ],
      };
      expect(() => run([claude, gpt], [decision])).toThrow("two current");
      expect(() => run([v2(claude), gpt], [decision])).toThrow("two current");
      expect(run([v2(claude), v2(gpt)], [decision])).toMatchObject({
        status: "gold",
        source: "adjudicated",
      });
    });
  });

  test("families on different digests are not gold", () => {
    const [out] = applyReview(
      [label],
      [claude, blind(label.links, "gpt-a", "openai", "p2")],
      [],
      visible,
      new Map([["slack-1", new Set(["p1", "p2"])]])
    );
    expect(out?.status).toBe("disputed");
  });

  test("a bound blind that disagrees disputes the label", () => {
    const [out] = review([claude, gpt, blind([], "gemini-a", "google")]);
    expect(out?.status).toBe("disputed");
  });

  test("a blind whose model does not belong to its family is rejected", () => {
    const bad = JSON.stringify([{ ...gpt, family: "anthropic" }]);
    const unknown = JSON.stringify([
      { ...gpt, model: "llama-3", family: "openai" },
    ]);
    expect(() => decodeBlinds(bad)).toThrow("not in family");
    expect(() => decodeBlinds(unknown)).toThrow("not in family");
    expect(decodeBlinds(JSON.stringify([gpt]))).toHaveLength(1);
  });

  describe("adjudication", () => {
    const decision = (resolves: Decision["resolves"]): Decision => ({
      focal: "slack-1",
      verdict: "none",
      links: [],
      by: "c",
      resolves,
    });
    const both = [
      { model: "claude-a", packet: "p1" },
      { model: "gpt-a", packet: "p1" },
    ];

    test("a valid adjudication becomes gold", () => {
      const [out] = review([claude, gpt], [decision(both)]);
      expect(out?.status).toBe("gold");
      expect(out?.source).toBe("adjudicated");
    });

    test("it needs two cited records", () => {
      expect(() => review([claude, gpt], [decision([])])).toThrow(
        "two current"
      );
      expect(() => review([claude, gpt], [decision(both.slice(0, 1))])).toThrow(
        "two current"
      );
    });

    test("it rejects records from one family", () => {
      expect(() =>
        review(
          [claude, blind(label.links, "claude-b")],
          [
            decision([
              { model: "claude-a", packet: "p1" },
              { model: "claude-b", packet: "p1" },
            ]),
          ]
        )
      ).toThrow("two current");
    });

    test("it rejects a stale digest", () => {
      const stale = [
        blind(label.links, "claude-a", "anthropic", "old"),
        blind(label.links, "gpt-a", "openai", "old"),
      ];
      expect(() =>
        review(stale, [
          decision([
            { model: "claude-a", packet: "old" },
            { model: "gpt-a", packet: "old" },
          ]),
        ])
      ).toThrow("two current");
    });

    test("it rejects two families on different current digests", () => {
      expect(() =>
        applyReview(
          [label],
          [claude, blind(label.links, "gpt-a", "openai", "p2")],
          [
            decision([
              { model: "claude-a", packet: "p1" },
              { model: "gpt-a", packet: "p2" },
            ]),
          ],
          visible,
          new Map([["slack-1", new Set(["p1", "p2"])]])
        )
      ).toThrow("on one packet");
    });

    test("it rejects a target not visible as of the focal", () => {
      expect(() =>
        applyReview(
          [label],
          [claude, gpt],
          [
            {
              ...decision(both),
              verdict: "link",
              links: [{ to: "github:x/pull/9", rel: "discusses" }],
            },
          ],
          (target) => target !== "github:x/pull/9",
          digests
        )
      ).toThrow("not visible");
    });

    test("it rejects a verdict that disagrees with its links", () => {
      const decide = (verdict: "link" | "none", links: Label["links"]) => () =>
        review([claude, gpt], [{ ...decision(both), verdict, links }]);
      expect(decide("link", [])).toThrow("verdict link with 0 links");
      expect(
        decide("none", [{ to: "github:x/pull/1", rel: "discusses" }])
      ).toThrow("verdict none with 1 links");
    });
  });
});

describe("packet digests", () => {
  const input = (id: string, minute: number, text: string) => ({
    idempotencyKey: id,
    occurredAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    subject: `slack:${id}`,
    type: "slack.message.created",
    title: id,
    text,
  });
  const chain = (texts: readonly string[]) =>
    asOfStreams(
      texts.map((text, index) => input(`e${index}`, index, text)),
      texts.map((_, index) => `e${index}`),
      1
    )[0]?.map((packet) => bytesDigest(packetBytes(packet))) ?? [];

  test("changing one event changes its digest and every later one", () => {
    const before = chain(["a", "b", "c"]);
    const after = chain(["a", "B", "c"]);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(after[2]).not.toBe(before[2]);
  });
});
