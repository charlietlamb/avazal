import { describe, expect, test } from "bun:test";
import { chainStatusPhrase } from "@/ledger/features/chains/chain-status-phrase";

const status = (type: string, detail?: string) => ({
  type,
  title: "Fallback title",
  at: "2026-12-06T10:00:00Z",
  ...(detail === undefined ? {} : { detail }),
});

describe("chainStatusPhrase", () => {
  test("names the environment a deploy reached or failed on", () => {
    expect(
      chainStatusPhrase(status("github.deployment.success", "infra"))
    ).toBe("Live on infra");
    expect(
      chainStatusPhrase(status("github.deployment.failure", "production"))
    ).toBe("Deploy failed on production");
  });

  test("names the branch and Linear state it moved to", () => {
    expect(chainStatusPhrase(status("github.commit.pushed", "main"))).toBe(
      "Pushed to main"
    );
    expect(chainStatusPhrase(status("linear.issue.moved", "In Review"))).toBe(
      "Moved to In Review"
    );
  });

  test("falls back to the event title for anything else", () => {
    expect(chainStatusPhrase(status("flightcontrol.swap.completed"))).toBe(
      "Fallback title"
    );
  });
});
