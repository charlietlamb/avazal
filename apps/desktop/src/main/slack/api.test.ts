import { describe, expect, test } from "bun:test";
import type { CookieJar } from "../cookie-jar";
import { makeSlackApi } from "./api";

const jarWith = (merged: string[][]): CookieJar =>
  ({
    header: () => "avazal.session=abc",
    merge: (cookies: readonly string[]) => merged.push([...cookies]),
    clear: () => undefined,
    flushed: () => Promise.resolve(),
  }) as CookieJar;

const connections = [
  {
    workspace: { id: "chws_T1", provider: "slack", externalId: "T1" },
    account: { memberId: "U1", status: "active" },
  },
  {
    workspace: { id: "chws_T2", provider: "slack", externalId: "T2" },
    account: { memberId: "U2", status: "reauth" },
  },
  {
    workspace: { id: "chws_G1", provider: "google", externalId: "G1" },
    account: { memberId: "U3", status: "active" },
  },
];

describe("slack api", () => {
  test("lists only active Slack connections with auth headers", async () => {
    const merged: string[][] = [];
    const seen: { url: string; init: RequestInit }[] = [];
    const api = makeSlackApi({
      apiUrl: "http://api.test",
      jar: jarWith(merged),
      request: (url, init) => {
        seen.push({ url, init });
        return Promise.resolve(
          new Response(JSON.stringify(connections), {
            headers: { "set-cookie": "avazal.session=next" },
          })
        );
      },
    });
    expect(await api.slackConnections()).toEqual([
      { workspaceId: "chws_T1", teamId: "T1", memberId: "U1" },
    ]);
    expect(seen[0]?.url).toBe("http://api.test/v1/chat/workspaces");
    expect((seen[0]?.init.headers as Record<string, string>).cookie).toBe(
      "avazal.session=abc"
    );
    expect(
      (seen[0]?.init.headers as Record<string, string>)["electron-origin"]
    ).toBe("com.avazal.desktop:/");
    expect(merged).toEqual([["avazal.session=next"]]);
  });

  test("imports a validated snapshot and returns the result", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const api = makeSlackApi({
      apiUrl: "http://api.test",
      jar: jarWith([]),
      request: (url, init) => {
        seen.push({ url, init });
        return Promise.resolve(
          Response.json({
            following: 2,
            unfollowed: 0,
            fetching: 2,
            skipped: 1,
          })
        );
      },
    });
    const result = await api.importThreads("chws_T1", {
      memberId: "U1",
      threads: [{ conversationId: "C1", rootId: "1.1", lastReadId: null }],
    });
    expect(result).toEqual({
      following: 2,
      unfollowed: 0,
      fetching: 2,
      skipped: 1,
    });
    expect(seen[0]?.url).toBe(
      "http://api.test/v1/chat/workspaces/chws_T1/followed-threads"
    );
    expect(seen[0]?.init.method).toBe("PUT");
    expect(JSON.parse(String(seen[0]?.init.body))).toEqual({
      memberId: "U1",
      threads: [{ conversationId: "C1", rootId: "1.1", lastReadId: null }],
    });
  });

  test("throws on a non-ok API response", async () => {
    const api = makeSlackApi({
      apiUrl: "http://api.test",
      jar: jarWith([]),
      request: () => Promise.resolve(new Response("no", { status: 401 })),
    });
    await expect(api.slackConnections()).rejects.toThrow("401");
  });
});
