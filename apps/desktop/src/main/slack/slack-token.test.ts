import { describe, expect, test } from "bun:test";
import type { SlackSession } from "./slack-session";
import { makeSlackTokens } from "./slack-token";
import type { TokenWindows } from "./token-window";

const signedInSession = {
  headers: {},
  readOnly: new Set(),
  session: { cookies: { get: () => Promise.resolve([{ name: "d" }]) } },
  sheets: new Set(),
} as unknown as SlackSession;

const pollingWindows = () => {
  const polls: ((token: string | null) => void)[] = [];
  const windows = {
    poll: () =>
      new Promise<string | null>((resolve) => {
        polls.push(resolve);
      }),
    stored: () => Promise.resolve(null),
    closeAll: () => undefined,
  } as unknown as TokenWindows;
  return { polls, windows };
};

const settle = () => new Promise((done) => setTimeout(done, 0));

const setup = () => {
  const { polls, windows } = pollingWindows();
  return { polls, tokens: makeSlackTokens(signedInSession, windows) };
};

describe("slack tokens", () => {
  test("concurrent lookups for a team share one token window poll", async () => {
    const { polls, tokens } = setup();
    const first = tokens.token("T1");
    const second = tokens.token("T1");
    await settle();
    polls[0]?.("xoxc-1");
    expect([await first, await second, polls.length]).toEqual([
      "xoxc-1",
      "xoxc-1",
      1,
    ]);
    expect(await tokens.token("T1")).toBe("xoxc-1");
  });

  test("a lookup after clear does not join the fetch from before it", async () => {
    const { polls, tokens } = setup();
    const before = tokens.token("T1");
    await settle();
    tokens.clear();
    const after = tokens.token("T1");
    await settle();
    polls[0]?.("xoxc-old");
    polls[1]?.("xoxc-new");
    expect([await before, await after, polls.length]).toEqual([
      null,
      "xoxc-new",
      2,
    ]);
    expect(await tokens.token("T1")).toBe("xoxc-new");
  });

  test("a miss cools the team down until thawed", async () => {
    const { polls, tokens } = setup();
    const miss = tokens.token("T1");
    await settle();
    polls[0]?.(null);
    expect(await miss).toBeNull();
    expect(await tokens.token("T1")).toBeNull();
    expect(polls.length).toBe(1);
    tokens.thaw();
    const retry = tokens.token("T1");
    await settle();
    polls[1]?.("xoxc-1");
    expect(await retry).toBe("xoxc-1");
  });

  test("an accepted token is used even while the team is cooling", async () => {
    const { polls, tokens } = setup();
    const miss = tokens.token("T1");
    await settle();
    polls[0]?.(null);
    await miss;
    tokens.accept("T1", "xoxc-accepted");
    expect([await tokens.token("T1"), polls.length]).toEqual([
      "xoxc-accepted",
      1,
    ]);
  });
});
