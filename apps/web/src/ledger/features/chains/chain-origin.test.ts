import { expect, test } from "bun:test";
import { chainOrigin } from "@/ledger/features/chains/chain-origin";

test.each([
  ["https://github.com/useautumn/autumn/pull/6855", "github", "Open in GitHub"],
  ["https://github.com/useautumn/autumn/issues/12", "github", "Open in GitHub"],
  ["https://linear.app/avazal/issue/ENG-418", "linear", "Open in Linear"],
  [
    "https://slack.com/app_redirect?team=T01&channel=C02&message_ts=1733222880.000000",
    "slack",
    "Open in Slack",
  ],
] as const)("%s opens in its provider", (url, kind, label) => {
  expect(chainOrigin({ url })).toEqual({ url, kind, label });
});

test("an unknown host still opens, named plainly", () => {
  expect(chainOrigin({ url: "https://example.com/x" })).toEqual({
    url: "https://example.com/x",
    label: "Open original",
  });
});

test("a lookalike host is not a provider", () => {
  expect(chainOrigin({ url: "https://notgithub.com/a" })?.kind).toBeUndefined();
});

test("a chain without a URL has no origin", () => {
  expect(chainOrigin({})).toBeUndefined();
});
