import { expect, test } from "bun:test";
import { workflowTriggerFromLink } from "./featured-workflows-api";

test("workflow links accept only Slack HTTPS shortcut identities", () => {
  expect(workflowTriggerFromLink("https://slack.com/shortcuts/Ft123")).toBe(
    "Ft123"
  );
  expect(
    workflowTriggerFromLink("https://slack.com/shortcuts/Ft123/?x=1")
  ).toBe("Ft123");
  for (const link of [
    "",
    "Ft123",
    "http://slack.com/shortcuts/Ft123",
    "https://slack.com.evil.test/shortcuts/Ft123",
    "https://user@slack.com/shortcuts/Ft123",
    "javascript:alert(1)",
    "https://slack.com/shortcuts/Ft123/extra",
    "https://slack.com/shortcuts/%46t123",
    "https://slack.com/shortcuts/123",
  ]) {
    expect(workflowTriggerFromLink(link)).toBeNull();
  }
});
