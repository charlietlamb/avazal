import { describe, expect, test } from "bun:test";
import { canvasMerge } from "../src/canvas-merge";

const BASE = "# Plan\n\nAlpha.\n\nBeta.\n\nGamma.";

describe("canvasMerge", () => {
  test("keeps edits from both sides to different paragraphs", () => {
    expect(
      canvasMerge({
        base: BASE,
        local: BASE.replace("Alpha.", "Alpha local."),
        remote: BASE.replace("Gamma.", "Gamma remote."),
      })
    ).toEqual({
      markdown: "# Plan\n\nAlpha local.\n\nBeta.\n\nGamma remote.",
      alternative: "# Plan\n\nAlpha local.\n\nBeta.\n\nGamma remote.",
      overwritten: false,
    });
  });

  test("the local edit wins a clash and the alternative keeps the remote one", () => {
    expect(
      canvasMerge({
        base: BASE,
        local: BASE.replace("Alpha.", "Alpha local.").replace(
          "Beta.",
          "Beta local."
        ),
        remote: BASE.replace("Beta.", "Beta remote."),
      })
    ).toEqual({
      markdown: "# Plan\n\nAlpha local.\n\nBeta local.\n\nGamma.",
      alternative: "# Plan\n\nAlpha local.\n\nBeta remote.\n\nGamma.",
      overwritten: true,
    });
  });

  test("a local edit already applied remotely is not a clash", () => {
    const local = BASE.replace("Beta.", "Beta local.");
    expect(canvasMerge({ base: BASE, local, remote: local })).toEqual({
      markdown: local,
      alternative: local,
      overwritten: false,
    });
  });

  test("keeps a remote paragraph when the local side deleted a neighbour", () => {
    expect(
      canvasMerge({
        base: BASE,
        local: BASE.replace("\n\nAlpha.", ""),
        remote: BASE.replace("Gamma.", "Gamma.\n\nDelta remote."),
      })?.markdown
    ).toBe("# Plan\n\nBeta.\n\nGamma.\n\nDelta remote.");
  });

  test("returns nothing for layouts it can't split into blocks", () => {
    expect(
      canvasMerge({
        base: "::: {.callout}\nA\n:::",
        local: "::: {.callout}\nB\n:::",
        remote: "::: {.callout}\nA\n:::",
      })
    ).toBeUndefined();
  });
});
