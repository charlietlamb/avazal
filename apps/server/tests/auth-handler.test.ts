import { expect, test } from "bun:test";
import { handleAuth } from "../src/routes/auth/handler";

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
    "/settings/mailboxes?error=no_organization"
  );
});

test("a callback failure without a code is reported as mailbox_not_created", async () => {
  const response = await handleAuth(
    callback,
    answering(new Response("boom", { status: 500 }))
  );
  expect(response.headers.get("location")).toBe(
    "/settings/mailboxes?error=mailbox_not_created"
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
