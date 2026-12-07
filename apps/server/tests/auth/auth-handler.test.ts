import { expect, test } from "bun:test";
import { handleAuth } from "../../src/routes/auth/handler";

const API = "http://127.0.0.1:3003";

const answering = (response: Response) => ({
  handler: async () => response,
});

const callback = new Request(
  `${API}/api/auth/oauth2/callback/gmail?code=granted&state=abc`
);

test("a failed gmail callback lands on mailboxes with its error code", async () => {
  const response = await handleAuth(
    callback,
    answering(
      Response.json(
        { code: "no_organization", message: "no workspace" },
        { status: 422 }
      )
    )
  );
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe(
    "/w/settings/mailboxes?error=no_organization"
  );
});

test("a callback failure without a code is reported as setup_failed", async () => {
  const response = await handleAuth(
    callback,
    answering(new Response("boom", { status: 500 }))
  );
  expect(response.headers.get("location")).toBe(
    "/w/settings/mailboxes?error=setup_failed"
  );
});

test("a link hook that rejects after the callback redirects with its code", async () => {
  const rejected = await handleAuth(callback, {
    handler: () =>
      Promise.reject({
        statusCode: 422,
        body: {
          code: "wrong_account",
          message: "The connection could not be set up",
        },
      }),
  });
  const unknown = await handleAuth(callback, {
    handler: () => Promise.reject(new Error("boom")),
  });
  expect(rejected.status).toBe(302);
  expect(rejected.headers.get("location")).toBe(
    "/w/settings/mailboxes?error=wrong_account"
  );
  expect(unknown.headers.get("location")).toBe(
    "/w/settings/mailboxes?error=setup_failed"
  );
});

test("a refused consent returns to the error page the link asked for", async () => {
  const refused = new Request(
    `${API}/api/auth/oauth2/callback/gmail?error=access_denied&state=abc`
  );
  const unreachable = { handler: () => Promise.reject(new Error("unused")) };
  const permissions = await handleAuth(refused, unreachable, async (state) =>
    state === "abc" ? "/w/settings/mailboxes" : undefined
  );
  const unknown = await handleAuth(
    refused,
    answering(
      Response.redirect(`${API}/api/auth/error?error=access_denied`, 302)
    ),
    async () => undefined
  );
  expect(permissions.headers.get("location")).toBe(
    "/w/settings/mailboxes?error=access_denied"
  );
  expect(unknown.headers.get("location")).toBe(
    "http://127.0.0.1:3003/api/auth/error?error=access_denied"
  );
});

test("a failed link returns to the error page it asked for with its code", async () => {
  const sources = async (state: string) =>
    state === "abc" ? "/sources?gmail=failed" : undefined;
  const rejected = await handleAuth(
    callback,
    {
      handler: () =>
        Promise.reject({ body: { code: "no_organization", message: "no" } }),
    },
    sources
  );
  const failed = await handleAuth(
    callback,
    answering(new Response("boom", { status: 500 })),
    sources
  );
  const stale = await handleAuth(
    callback,
    answering(
      Response.redirect("http://localhost:3005/?error=state_mismatch", 302)
    ),
    sources
  );
  expect(rejected.headers.get("location")).toBe(
    "/sources?gmail=failed&error=no_organization"
  );
  expect(failed.headers.get("location")).toBe(
    "/sources?gmail=failed&error=setup_failed"
  );
  expect(stale.headers.get("location")).toBe(
    "/sources?gmail=failed&error=state_mismatch"
  );
});

test("successful callbacks and other auth routes pass through", async () => {
  const redirect = Response.redirect("http://localhost:3005/inbox", 302);
  const ok = await handleAuth(callback, answering(redirect));
  const signIn = await handleAuth(
    new Request(`${API}/api/auth/sign-in/email`),
    answering(Response.json({ code: "INVALID_PASSWORD" }, { status: 401 }))
  );
  expect(ok.headers.get("location")).toBe("http://localhost:3005/inbox");
  expect(signIn.status).toBe(401);
});

test("a gmail callback with a stale state lands on mailboxes instead of the sign-in page", async () => {
  const response = await handleAuth(
    callback,
    answering(
      Response.redirect("http://localhost:3005/?error=state_mismatch", 302)
    )
  );
  expect(response.headers.get("location")).toBe(
    "/w/settings/mailboxes?error=state_mismatch"
  );
});

test("a failed slack callback returns to chat with its error code", async () => {
  const slack = new Request(
    `${API}/api/auth/oauth2/callback/slack?code=granted&state=abc`
  );
  const failed = await handleAuth(
    slack,
    answering(
      Response.json(
        { code: "account_already_linked_to_different_user" },
        { status: 400 }
      )
    )
  );
  const stale = await handleAuth(
    slack,
    answering(
      Response.redirect("http://localhost:3005/?error=state_mismatch", 302)
    )
  );
  expect(failed.headers.get("location")).toBe(
    "/w/chat?error=account_already_linked_to_different_user"
  );
  expect(stale.headers.get("location")).toBe("/w/chat?error=state_mismatch");
});
