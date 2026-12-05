import { describe, expect, test } from "bun:test";
import { dashboardView } from "@/components/dashboard/dashboard-gate";

const warm = { data: { user: { id: "u1" } }, isPending: false };
const pending = { data: null, isPending: true };
const settled = { data: null, isPending: false };

describe("dashboardView", () => {
  test("a route that says signed out wins over a warm live session", () => {
    expect(dashboardView("signedOut", warm)).toBe("signedOut");
    expect(dashboardView("signedOut", pending)).toBe("signedOut");
  });

  test("shows the dashboard only on a confirmed session", () => {
    expect(dashboardView("signedIn", warm)).toBe("dashboard");
    expect(dashboardView("signedIn", pending)).toBe("dashboard");
    expect(dashboardView("unreachable", warm)).toBe("dashboard");
    expect(dashboardView("unreachable", pending)).toBe("signedOut");
    expect(dashboardView("signedIn", settled)).toBe("signedOut");
  });

  test("keeps waitlisted users on the waitlist", () => {
    expect(dashboardView("waitlisted", pending)).toBe("waitlisted");
    expect(dashboardView("waitlisted", settled)).toBe("signedOut");
  });
});
