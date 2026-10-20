import { describe, expect, test } from "bun:test";
import {
  brandableDomain,
  pickLogo,
  workspaceBrand,
} from "../src/brand-profile";

const logo = (
  url: string,
  type: string,
  mode: string,
  width: number,
  height = width
) => ({ url, type, mode, resolution: { width, height } });

describe("pickLogo", () => {
  test("prefers a square icon over a wordmark", () => {
    expect(
      pickLogo([
        logo("wordmark", "logo", "light", 90, 24),
        logo("icon", "icon", "light", 64),
      ])
    ).toBe("icon");
  });

  test("prefers an icon with its own background, then one for light mode", () => {
    expect(
      pickLogo([
        logo("dark", "icon", "dark", 180),
        logo("light", "icon", "light", 64),
        logo("opaque", "icon", "has_opaque_background", 32),
      ])
    ).toBe("opaque");
    expect(
      pickLogo([
        logo("dark", "icon", "dark", 180),
        logo("light", "icon", "light", 64),
      ])
    ).toBe("light");
  });

  test("takes the sharpest of equal icons", () => {
    expect(
      pickLogo([
        logo("small", "icon", "light", 64),
        logo("large", "icon", "light", 180),
      ])
    ).toBe("large");
  });

  test("is null without logos", () => {
    expect(pickLogo([])).toBeNull();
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
    ).toEqual({ logo: "icon", title: "OpenAI" });
  });

  test("is null when the brand has no logo", () => {
    expect(
      workspaceBrand({ brand: { title: "OpenAI", logos: [] } })
    ).toBeNull();
    expect(workspaceBrand({})).toBeNull();
  });
});
