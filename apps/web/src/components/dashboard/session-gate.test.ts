import { describe, expect, test } from "bun:test";
import { dashboardView } from "@/components/dashboard/session-gate";

const warm = { data: { user: { id: "u1" } }, isPending: false };
const pending = { data: null, isPending: true };
const settled = { data: null, isPending: false };
const failed = { data: null, error: { status: 503 }, isPending: false };

describe("dashboardView", () => {
  test("a route that says signed out wins over a warm live session", () => {
    expect(dashboardView("signedOut", warm, true)).toBe("signedOut");
    expect(dashboardView("signedOut", pending, true)).toBe("signedOut");
  });

  test("shows the dashboard only on a confirmed session", () => {
    expect(dashboardView("signedIn", warm, true)).toBe("dashboard");
    expect(dashboardView("signedIn", pending, true)).toBe("dashboard");
    expect(dashboardView("unreachable", warm, false)).toBe("dashboard");
    expect(dashboardView("signedIn", settled, true)).toBe("signedOut");
  });

  test("an unreachable check keeps a session cookie on the dashboard", () => {
    expect(dashboardView("unreachable", pending, true)).toBe("dashboard");
    expect(dashboardView("unreachable", failed, true)).toBe("dashboard");
    expect(dashboardView("unreachable", settled, true)).toBe("signedOut");
    expect(dashboardView("unreachable", pending, false)).toBe("signedOut");
    expect(dashboardView("unreachable", failed, false)).toBe("signedOut");
  });

  test("a failed live check keeps a confirmed session", () => {
    expect(dashboardView("signedIn", failed, true)).toBe("dashboard");
    expect(dashboardView("noOrganization", failed, true)).toBe(
      "noOrganization"
    );
  });

  test("keeps missing workspace separate from a signed-out session", () => {
    expect(dashboardView("noOrganization", warm, true)).toBe("noOrganization");
    expect(dashboardView("noOrganization", pending, true)).toBe(
      "noOrganization"
    );
    expect(dashboardView("noOrganization", settled, true)).toBe("signedOut");
  });
});
