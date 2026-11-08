import { describe, expect, test } from "bun:test";
import {
  brandableDomain,
  pickLogos,
  workspaceBrand,
} from "../src/organizations/brand-profile";

const logo = (
  url: string,
  type: string,
  mode: string,
  width: number,
  colors: readonly string[] = [],
  height = width
) => ({
  url,
  type,
  mode,
  resolution: { width, height },
  colors: colors.map((hex) => ({ hex })),
});

describe("pickLogos", () => {
  test("pairs a light and a dark icon so each theme gets its own", () => {
    expect(
      pickLogos([
        logo("wordmark", "logo", "light", 90, [], 24),
        logo("light", "icon", "light", 128, ["#242b2c"]),
        logo("dark", "icon", "dark", 512, ["#6a6a6d", "#ebeaea"]),
      ])
    ).toEqual({ logo: "light", darkLogo: "dark", monochrome: null });
  });

  test("marks a lone black or white glyph so the other theme inverts it", () => {
    expect(
      pickLogos([logo("black", "icon", "light", 64, ["#040404"])])
    ).toEqual({ logo: "black", darkLogo: null, monochrome: "dark" });
    expect(
      pickLogos([logo("white", "icon", "dark", 180, ["#fafafa"])])
    ).toEqual({ logo: "white", darkLogo: null, monochrome: "light" });
  });

  test("leaves logos with unknown colours alone", () => {
    expect(
      pickLogos([
        logo("adaptive", "icon", "light", 180),
        logo("black", "icon", "light", 64, ["#040404"]),
      ])
    ).toEqual({ logo: "adaptive", darkLogo: null, monochrome: null });
  });

  test("leaves coloured and boxed icons as they are", () => {
    expect(
      pickLogos([logo("stripe", "icon", "dark", 512, ["#543cfc", "#a494fc"])])
    ).toEqual({ logo: "stripe", darkLogo: null, monochrome: null });
    expect(
      pickLogos([
        logo("boxed", "icon", "has_opaque_background", 64, ["#040404"]),
        logo("bare", "icon", "light", 180, ["#040404"]),
      ])
    ).toEqual({ logo: "boxed", darkLogo: null, monochrome: null });
  });

  test("prefers a square icon over a wordmark, then the sharpest", () => {
    expect(
      pickLogos([
        logo("wordmark", "logo", "light", 90, [], 24),
        logo("small", "icon", "light", 64),
        logo("large", "icon", "light", 180),
      ])?.logo
    ).toBe("large");
  });

  test("is null without logos", () => {
    expect(pickLogos([])).toBeNull();
  });
});

describe("brandableDomain", () => {
  test("brands the workspace named after a work email's company", () => {
    expect(brandableDomain({ email: "sam@openai.com", name: "Openai" })).toBe(
      "openai.com"
    );
  });

  test("leaves renamed workspaces and personal emails alone", () => {
    expect(
      brandableDomain({ email: "sam@openai.com", name: "Side project" })
    ).toBeNull();
    expect(
      brandableDomain({ email: "sam@gmail.com", name: "Sam's workspace" })
    ).toBeNull();
  });
});

describe("workspaceBrand", () => {
  test("reads the logo and the company name", () => {
    expect(
      workspaceBrand({
        brand: {
          title: " OpenAI ",
          logos: [logo("icon", "icon", "light", 180)],
        },
      })
    ).toEqual({
      logo: "icon",
      darkLogo: null,
      monochrome: null,
      title: "OpenAI",
    });
  });

  test("is null when the brand has no logo", () => {
    expect(
      workspaceBrand({ brand: { title: "OpenAI", logos: [] } })
    ).toBeNull();
    expect(workspaceBrand({})).toBeNull();
  });
});
