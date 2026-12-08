import { describe, expect, test } from "bun:test";
import { decodeRun, ledgerRunLink, ledgerRunSource } from "./ledger-run-source";
import { runView } from "./ledger-trigger-view";

const payload = {
  id: "fir_0123456789abcdefghijklmnop",
  triggerId: "trg_0123456789abcdefghijklmnop",
  destination: { _tag: "Channel", id: "C123", name: "release" },
  status: "sent",
  reason: null,
  at: "2026-12-08T00:00:00.000Z",
  settledAt: "2026-12-08T00:00:01.000Z",
};

describe("Ledger run source", () => {
  test("preserves the internal chain link for a legacy API run", () => {
    const id = "wrk_0123456789abcdefghijklmnop";
    const run = runView(
      decodeRun({
        ...payload,
        chain: { id, key: "AVA-1", title: "Fix retries" },
      })
    );

    expect(run.title).toBe("AVA-1 · Fix retries · #release");
    expect(run.report?.deliveries[0]?.route).toBe("Channel");
    expect(ledgerRunLink(run)).toEqual({
      label: "Open chain",
      to: { to: "/chains/$chainId", params: { chainId: id } },
    });
  });

  test("links an event-only run with a source URL", () => {
    const href = "https://avazal.slack.com/archives/C123/p456";
    const run = runView(
      decodeRun({
        ...payload,
        chain: null,
        eventLabel: " Slack reply ",
        sourceUrl: href,
      })
    );

    expect(run.title).toBe("Slack reply · #release");
    expect(ledgerRunLink(run)).toEqual({ label: "Open source", href });
  });

  test("shows a fallback label without a source URL", () => {
    const source = ledgerRunSource({ chain: null });
    expect(source.title).toBe("Slack message");
    expect(ledgerRunLink(source)).toBeNull();
  });

  test("does not render an event URL as an internal route or unsafe link", () => {
    for (const sourceUrl of ["/chains/work-1", "javascript:alert(1)"]) {
      const source = ledgerRunSource({ chain: null, sourceUrl });
      expect(ledgerRunLink(source)).toBeNull();
    }
  });
});
