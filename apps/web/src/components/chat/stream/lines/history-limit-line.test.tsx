import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { HistoryLimitLine } from "@/components/chat/stream/lines/history-limit-line";

test("the free-plan line names the provider between two rules", () => {
  const html = renderToStaticMarkup(<HistoryLimitLine provider="Slack" />);
  expect(
    html.startsWith('<div class="flex h-11 items-center gap-3 px-6 text-xs">')
  ).toBe(true);
  expect(html.match(/h-px flex-1 bg-border-subtle/g)?.length).toBe(2);
  expect(html).toContain("Older messages are hidden on Slack&#x27;s free plan");
  expect(html).toContain('href="https://slack.com/pricing"');
});
