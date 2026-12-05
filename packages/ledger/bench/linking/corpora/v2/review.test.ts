import { describe, expect, test } from "bun:test";
import type { Label } from "./label";
import { applyReview, type Blind } from "./review";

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
  const blind = (targets: Blind["targets"]): Blind => ({
    focal: "slack-1",
    verdict: "link",
    targets,
    model: "m",
  });
  const visible = () => true;

  test("duplicate blind targets do not count as agreement", () => {
    const [out] = applyReview(
      [label],
      [
        [
          blind([
            { to: "github:x/pull/1", rel: "discusses" },
            { to: "github:x/pull/1", rel: "discusses" },
          ]),
        ],
      ],
      [],
      visible
    );
    expect(out?.status).toBe("disputed");
  });

  test("a generator label missing a family's blind label is not gold", () => {
    const [out] = applyReview([label], [[blind(label.links)], []], [], visible);
    expect(out?.status).toBe("disputed");
  });

  test("agreement needs the exact relation", () => {
    const [out] = applyReview(
      [label],
      [
        [
          blind([
            { to: "github:x/pull/1", rel: "touches" },
            { to: "github:x/pull/2", rel: "touches" },
          ]),
        ],
      ],
      [],
      visible
    );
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
    const agreed = applyReview(
      [pr],
      [
        [
          {
            ...blind([{ to: "linear:AVZ-1", rel: "implements" }]),
            focal: "pr-7-opened",
          },
        ],
      ],
      [],
      visible
    );
    const disagreed = applyReview(
      [pr],
      [[{ ...blind([]), verdict: "none", focal: "pr-7-opened" }]],
      [],
      visible
    );
    expect(agreed[0]?.status).toBe("gold");
    expect(disagreed[0]?.status).toBe("disputed");
  });

  test("adjudication rejects a target not visible as of the focal", () => {
    expect(() =>
      applyReview(
        [label],
        [],
        [
          {
            focal: "slack-1",
            verdict: "link",
            links: [{ to: "github:x/pull/9", rel: "discusses" }],
            by: "charlie",
          },
        ],
        (target) => target !== "github:x/pull/9"
      )
    ).toThrow("not visible");
  });

  test("adjudication rejects a verdict that disagrees with its links", () => {
    const decide = (verdict: "link" | "none", links: Label["links"]) => () =>
      applyReview(
        [label],
        [],
        [{ focal: "slack-1", verdict, links, by: "c" }],
        visible
      );
    expect(decide("link", [])).toThrow("verdict link with 0 links");
    expect(
      decide("none", [{ to: "github:x/pull/1", rel: "discusses" }])
    ).toThrow("verdict none with 1 links");
  });
});
