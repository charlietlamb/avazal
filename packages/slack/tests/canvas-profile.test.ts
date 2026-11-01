import { describe, expect, test } from "bun:test";
import { canvasBodyStep, verifiesCanvas } from "../src/canvas-contract";
import {
  canvasReadIssue,
  canvasStructure,
  canvasWriteIssue,
  slackEditMarkdown,
} from "../src/canvas-profile";
import shapes from "./fixtures/canvas-shapes.json";

const snapshot = (markdown: string) => ({ title: "Plan", markdown });
const RICH = { richWrites: true };
const PLAIN = { richWrites: false };

describe("canvas shapes", () => {
  test.each(
    shapes.map((shape) => [shape.name, shape] as const)
  )("%s reads, verifies and classifies writes", (_, shape) => {
    expect(canvasReadIssue(shape.markdown)).toBeUndefined();
    expect(canvasStructure(shape.markdown)).toBeDefined();
    expect(
      verifiesCanvas(snapshot(shape.markdown), snapshot(`${shape.markdown}\n`))
    ).toBe(true);
    expect(canvasWriteIssue(shape.markdown, RICH) === undefined).toBe(
      shape.write === "ok"
    );
  });

  test("every shape is distinct to verification", () => {
    const structures = shapes.map((shape) => canvasStructure(shape.markdown));
    expect(new Set(structures).size).toBe(shapes.length);
  });
});

describe("Slack tokens in verification", () => {
  test("treats Slack's mention syntaxes as the same mention", () => {
    for (const [remote, local] of [
      ["Owner <@U1>", "Owner ![](@U1)"],
      ["Owner <@U1>", "Owner <@U1|maya>"],
      ["See <#C1>", "See ![](#C1)"],
      ["See <#C1|general>", "See <#C1>"],
    ] as const) {
      expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(true);
    }
  });

  test("detects changed, moved, dropped and literal tokens", () => {
    for (const [remote, local] of [
      ["Owner <@U2>", "Owner <@U1>"],
      ["Owner <#C1>", "Owner <@C1>"],
      ["Owner", "Owner <@U1>"],
      ["<@U1> owner", "Owner <@U1>"],
      ["Owner &lt;@U1&gt;", "Owner <@U1>"],
      ["Owner `<@U1>`", "Owner <@U1>"],
      ["Due <!date^1^{date}|a>", "Due <!date^1^{date}|b>"],
      ["<!channel> ship", "<!here> ship"],
      ["`<@U1|a>`", "`<@U1|b>`"],
    ] as const) {
      expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(false);
    }
  });
});

describe("callouts in verification", () => {
  test("ignores padding and spacing around callouts", () => {
    for (const [remote, local] of [
      ["::: {.callout}\nBody\n:::", "::: {.callout}\n\nBody\n\n:::"],
      [
        "Intro\n\n::: {.callout}\nBody\n:::",
        "Intro\n::: {.callout}\nBody\n:::",
      ],
      [":::{.callout}\nBody\n:::", "::: {.callout}\nBody\n:::"],
    ] as const) {
      expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(true);
    }
  });

  test("detects content moving into or out of a callout", () => {
    for (const [remote, local] of [
      ["::: {.callout}\nBody\n:::", "Body"],
      ["::: {.callout}\nA\n:::\n\nB", "::: {.callout}\nA\n\nB\n:::"],
      ["::: {.callout}\nA\n:::", "::: {.callout}\nB\n:::"],
      ["::: {.callout}\n- [ ] a\n:::", "::: {.callout}\n- [x] a\n:::"],
    ] as const) {
      expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(false);
    }
  });
});

describe("canvas write profile", () => {
  test.each([
    ["#### Deep", "headings below level 3"],
    ["<div>x</div>", "Raw HTML"],
    ["<https://avazal.com>", "autolinks"],
    ["a > b", "angle brackets"],
    ["See [notes](#notes)", "absolute link"],
    ["See [notes][1]\n\n[1]: https://avazal.com", "reference links"],
    ["Text[^1]\n\n[^1]: note", "footnotes"],
    ["> - quoted list", "inside quotes"],
    ["- item\n\n  ```\n  code\n  ```", "inside lists"],
    ["::: {.callout}\n| A |\n| - |\n| 1 |\n:::", "inside callouts"],
    ["::: {.callout}\n```\ncode\n```\n:::", "inside callouts"],
    ["::: {.callout}\n::: {.callout}\nx\n:::\n:::", "inside callouts"],
    ["::: {.column}\nx\n:::", "only inside a column layout"],
    ["::: {.note}\nx\n:::", "Only callouts and column layouts"],
    ["::: {.layout}\nloose text\n:::", "only hold columns"],
    [
      "::: {.layout}\n::: {.column}\n| A |\n| - |\n| 1 |\n:::\n:::",
      "inside columns",
    ],
    [
      "::: {.layout}\n::: {.column}\n::: {.callout}\nx\n:::\n:::\n:::",
      "inside callouts and columns",
    ],
    [
      `::: {.layout}\n${"::: {.column}\nx\n:::\n".repeat(4)}:::`,
      "at most three columns",
    ],
    [
      "::: {.callout}\n::: {.layout}\n::: {.column}\nx\n:::\n:::\n:::",
      "inside other blocks",
    ],
    ["![logo](https://avazal.com/logo.png)", "stored in Slack"],
    ["::: {.callout}\nopen", "Unclosed"],
    ["Line\r\nbreak", "Carriage"],
    ["<!here> ship", "@here"],
    [
      `| ${Array.from({ length: 16 }, () => "c").join(" | ")} |\n| ${Array.from({ length: 16 }, () => "-").join(" | ")} |\n${Array.from({ length: 19 }, () => `| ${Array.from({ length: 16 }, () => "x").join(" | ")} |`).join("\n")}`,
      "300 cells",
    ],
  ])("refuses %j", (markdown, reason) => {
    expect(canvasWriteIssue(markdown, RICH)).toContain(reason);
  });

  test("translates text mentions to Slack's documented edit syntax only", () => {
    expect(
      slackEditMarkdown(
        "Owner <@U1|maya> in <#C1>, `<@U2>`\n\n```\n<#C2>\n```\n\n::: {.callout}\n<@U3>\n:::"
      )
    ).toBe(
      "Owner ![](@U1) in ![](#C1), `<@U2>`\n\n```\n<#C2>\n```\n\n::: {.callout}\n![](@U3)\n:::"
    );
  });

  test("plans replacement and append steps in Slack's edit syntax", () => {
    const base = snapshot("Owner <@U1>");
    expect(
      canvasBodyStep(
        {
          base,
          local: snapshot("Lead <@U1>"),
          bodyWrite: "replace-document",
        },
        RICH
      )
    ).toEqual({
      _tag: "Step",
      step: { _tag: "ReplaceDocument", markdown: "Lead ![](@U1)" },
    });
    expect(
      canvasBodyStep(
        { base, local: snapshot("Owner <@U1>\n\nAsk <#C1>") },
        RICH
      )
    ).toEqual({
      _tag: "Step",
      step: { _tag: "Append", markdown: "Ask ![](#C1)" },
    });
  });

  test("explains why a write is refused", () => {
    const refusal = canvasBodyStep(
      {
        base: snapshot("As of <!date^1792922400^{date_short}|26 Oct>"),
        local: snapshot("As of <!date^1792922400^{date_short}|27 Oct>"),
        bodyWrite: "replace-document",
      },
      RICH
    );
    expect(refusal).toEqual({
      _tag: "Refused",
      reason:
        "Slack has no verified write syntax for @here, user group and date tokens. Your draft is preserved.",
    });
  });

  test("appends plain text to a canvas whose existing body cannot be rewritten", () => {
    const base = snapshot(
      "<!here> As of <!date^1792922400^{date_short}|26 Oct>"
    );
    expect(
      canvasBodyStep(
        { base, local: snapshot(`${base.markdown}\n\nAdded`) },
        RICH
      )
    ).toEqual({ _tag: "Step", step: { _tag: "Append", markdown: "Added" } });
  });
});

const MENTIONS_OFF =
  "Mentions, dates and @here can't be saved to Slack from Avazal yet";
const CALLOUTS_OFF = "Callouts can't be saved to Slack from Avazal yet";

describe("canvas writes with rich writes off", () => {
  test.each([
    ["Owner <@U1>", MENTIONS_OFF],
    ["Owner ![](@U1)", MENTIONS_OFF],
    ["See <#C1|general>", MENTIONS_OFF],
    ["<!here> ship", MENTIONS_OFF],
    ["Due <!date^1792922400^{date_short}|26 Oct>", MENTIONS_OFF],
    ["Ask <!subteam^S1|@design>", MENTIONS_OFF],
    ["::: {.callout}\nPlain\n:::", CALLOUTS_OFF],
    ["::: {.callout}\nOwner <@U1>\n:::", MENTIONS_OFF],
  ])("refuses %j", (markdown, reason) => {
    expect(canvasWriteIssue(markdown, PLAIN)).toBe(reason);
  });

  test("still writes plain Markdown and tokens that are only code", () => {
    for (const markdown of [
      "## Plan\n\n- [x] done\n\n| A | B |\n| --- | --- |\n| 1 | 2 |",
      "Use `<@U1>` literally\n\n```\n::: {.callout}\n<!here>\n:::\n```",
    ]) {
      expect(canvasWriteIssue(markdown, PLAIN)).toBeUndefined();
    }
  });

  test("refuses replacing a document that holds tokens or callouts", () => {
    for (const [base, reason] of [
      ["Owner <@U1>\n\nOld", MENTIONS_OFF],
      ["::: {.callout}\nNote\n:::\n\nOld", CALLOUTS_OFF],
    ] as const) {
      expect(
        canvasBodyStep(
          {
            base: snapshot(base),
            local: snapshot(base.replace("Old", "New")),
            bodyWrite: "replace-document",
          },
          PLAIN
        )
      ).toEqual({
        _tag: "Refused",
        reason: `${reason}. Your draft is preserved.`,
      });
    }
  });

  test("appends plain text after tokens and callouts but not new ones", () => {
    const base = snapshot("Owner <@U1>\n\n::: {.callout}\nNote\n:::");
    expect(
      canvasBodyStep(
        { base, local: snapshot(`${base.markdown}\n\nPlain addition`) },
        PLAIN
      )
    ).toEqual({
      _tag: "Step",
      step: { _tag: "Append", markdown: "Plain addition" },
    });
    expect(
      canvasBodyStep(
        { base, local: snapshot(`${base.markdown}\n\nAsk <@U2>`) },
        PLAIN
      )
    ).toEqual({
      _tag: "Refused",
      reason: `${MENTIONS_OFF}. Your draft is preserved.`,
    });
  });
});
