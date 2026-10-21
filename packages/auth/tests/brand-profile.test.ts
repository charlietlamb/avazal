import { describe, expect, test } from "bun:test";
import {
  brandableDomain,
  pickLogos,
  workspaceBrand,
} from "../src/brand-profile";

const logo = (
  url: string,
  type: string,
  mode: string,
  width: number,
  height = width
) => ({ url, type, mode, resolution: { width, height } });

describe("pickLogos", () => {
  test("pairs a light and a dark icon so each theme gets its own", () => {
    expect(
      pickLogos([
        logo("wordmark", "logo", "light", 90, 24),
        logo("light", "icon", "light", 180),
        logo("dark", "icon", "dark", 180),
      ])
    ).toEqual({ logo: "light", darkLogo: "dark" });
  });

  test("without a pair, uses one icon for both, preferring its own background", () => {
    expect(
      pickLogos([
        logo("light", "icon", "light", 180),
        logo("opaque", "icon", "has_opaque_background", 64),
      ])
    ).toEqual({ logo: "opaque", darkLogo: null });
  });

  test("prefers a square icon over a wordmark, then the sharpest", () => {
    expect(
      pickLogos([
        logo("wordmark", "logo", "light", 90, 24),
        logo("small", "icon", "has_opaque_background", 64),
        logo("large", "icon", "has_opaque_background", 180),
      ])
    ).toEqual({ logo: "large", darkLogo: null });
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
    ).toEqual({ logo: "icon", darkLogo: null, title: "OpenAI" });
  });

  test("is null when the brand has no logo", () => {
    expect(
      workspaceBrand({ brand: { title: "OpenAI", logos: [] } })
    ).toBeNull();
    expect(workspaceBrand({})).toBeNull();
  });
});
