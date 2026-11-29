import { describe, expect, test } from "bun:test";
import { launchesNewTab } from "./use-launch-new-tab";

describe("launchesNewTab", () => {
  test("opens the New tab on a plain launch", () => {
    expect(launchesNewTab("app://avazal/")).toBe(true);
    expect(launchesNewTab("app://avazal/?view=inbox")).toBe(true);
  });

  test("keeps a deep-linked channel or thread in front", () => {
    expect(launchesNewTab("app://avazal/chat?conversation=C1")).toBe(false);
    expect(launchesNewTab("app://avazal/chat?conversation=C1&thread=1.2")).toBe(
      false
    );
    expect(launchesNewTab("app://avazal/mail")).toBe(false);
  });
});
