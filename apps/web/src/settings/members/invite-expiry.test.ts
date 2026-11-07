import { expect, test } from "bun:test";
import { inviteExpiry } from "@/settings/members/invite-expiry";

const NOW = new Date("2026-10-19T12:00:00Z");
const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

test("invite expiry reads in hours, then days, then expired", () => {
  expect(inviteExpiry(later(5), NOW)).toBe("expires in 5 hours");
  expect(inviteExpiry(later(47), NOW)).toBe("expires in 2 days");
  expect(inviteExpiry(later(-1), NOW)).toBe("expired");
});
