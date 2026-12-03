import { describe, expect, test } from "bun:test";
import { capabilityRowView } from "@/settings/forms/capability-row";

describe("capabilityRowView", () => {
  test("a granted calendar shows as connected with nothing to do", () => {
    expect(capabilityRowView("calendar", "granted")).toEqual({
      title: "Calendar",
      description: null,
      status: { label: "Connected", tone: "ok" },
      action: null,
    });
  });

  test("a missing calendar asks to connect", () => {
    expect(capabilityRowView("calendar", "missing")).toMatchObject({
      title: "Calendar",
      status: null,
      action: "Connect",
    });
  });

  test("a partial grant asks for the rest", () => {
    expect(capabilityRowView("calendar", "partial")).toMatchObject({
      description: "Partly connected",
      status: null,
      action: "Give access",
    });
  });
});
