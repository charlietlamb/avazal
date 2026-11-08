import { expect, test } from "bun:test";
import { limitText, usedText } from "@/settings/billing/billing-view";

test("usage reads as used over the limit", () => {
  const unlimited = { feature: "emails", used: 1200, limit: null } as const;
  const capped = { feature: "drafts", used: 3, limit: 5000 } as const;
  expect(usedText(unlimited)).toBe("1,200");
  expect(limitText(unlimited)).toBe("/ unlimited");
  expect(limitText(capped)).toBe("/ 5,000");
});
