import { describe, expect, test } from "bun:test";
import { sessionOf } from "@/lib/auth/session-state";

const SIGNED_IN_BODY = { session: { token: "t1" }, user: { id: "u1" } };

const answer = (response: Response | null) => () => Promise.resolve(response);

const unasked = () => {
  throw new Error("access was checked");
};

describe("sessionOf", () => {
  test("is unreachable without a response or on a server failure", async () => {
    expect(await sessionOf(null, unasked)).toEqual({ session: "unreachable" });
    for (const status of [429, 500, 502, 503, 504]) {
      expect(await sessionOf(new Response("", { status }), unasked)).toEqual({
        session: "unreachable",
      });
    }
  });

  test("is signed out on a 401 or a session with no user", async () => {
    expect(await sessionOf(new Response("", { status: 401 }), unasked)).toEqual(
      { session: "signedOut" }
    );
    expect(await sessionOf(Response.json(null), unasked)).toEqual({
      session: "signedOut",
    });
    expect(await sessionOf(Response.json({ user: {} }), unasked)).toEqual({
      session: "signedOut",
    });
  });

  test("is unreachable when the session body is not JSON", async () => {
    expect(await sessionOf(new Response("<html>"), unasked)).toEqual({
      session: "unreachable",
    });
  });

  test("keeps a signed-in identity without a workspace recoverable", async () => {
    const refused = Response.json({ _tag: "NoOrganization" }, { status: 403 });
    expect(
      await sessionOf(Response.json(SIGNED_IN_BODY), answer(refused))
    ).toEqual({ session: "noOrganization", userId: "u1" });
  });

  test("handles a session expiring between identity and workspace checks", async () => {
    const expired = new Response(null, { status: 401 });
    expect(
      await sessionOf(Response.json(SIGNED_IN_BODY), answer(expired))
    ).toEqual({ session: "signedOut" });
  });

  test("is signed in when access allows it or fails another way", async () => {
    const signedIn = { session: "signedIn" as const, userId: "u1" };
    for (const access of [
      Response.json({ ok: true }),
      Response.json({ _tag: "AccessPending" }, { status: 403 }),
      new Response(null, { status: 503 }),
      Response.json({ _tag: "FeatureOff" }, { status: 403 }),
      new Response("nope", { status: 403 }),
      null,
    ]) {
      expect(
        await sessionOf(Response.json(SIGNED_IN_BODY), answer(access))
      ).toEqual(signedIn);
    }
  });
});
