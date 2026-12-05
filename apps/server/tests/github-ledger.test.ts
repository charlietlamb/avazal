import { expect, mock, test } from "bun:test";
import { createHmac } from "node:crypto";
import { withGithubLedger } from "../src/routes/github-ledger";
import { githubSignatureMatches } from "../src/routes/webhooks/github-delivery";

const API = "https://api.avazal.com";
const SITE = "https://www.avazal.com";
const SETUP = "/v1/work/connections/github/setup";

test("GitHub setup only relays Ledger state to the configured site", async () => {
  const workspace = mock(async () => new Response(null, { status: 204 }));
  const ledger = mock(async () => new Response(null, { status: 204 }));
  const handle = withGithubLedger(workspace, ledger, SITE);
  const request = new Request(
    `${API}${SETUP}?state=ledger_fixture&installation_id=42&redirect_uri=https://example.com`,
    { headers: { "x-forwarded-host": "example.com" } }
  );
  const response = await handle(request);
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe(
    `${SITE}/api/ledger/github/setup?state=ledger_fixture&installation_id=42`
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(workspace).not.toHaveBeenCalled();
  expect(ledger).not.toHaveBeenCalled();

  const workspaceRequest = new Request(
    `${API}${SETUP}?state=5ad5eb15-2de0-4154-91f7-1edbb247aa87&installation_id=42`
  );
  expect((await handle(workspaceRequest)).status).toBe(204);
  expect(workspace).toHaveBeenCalledWith(workspaceRequest);

  const approval = await handle(
    new Request(
      `${API}${SETUP}?state=ledger_fixture&setup_action=request&code=ignored`
    )
  );
  expect(approval.headers.get("location")).toBe(
    `${SITE}/api/ledger/github/setup?state=ledger_fixture&setup_action=request`
  );

  const approvalWithId = await handle(
    new Request(
      `${API}${SETUP}?state=ledger_fixture&setup_action=request&installation_id=42`
    )
  );
  expect(approvalWithId.headers.get("location")).toBe(
    approval.headers.get("location")
  );

  const invalid = new Request(
    `${API}${SETUP}?state=ledger_fixture&installation_id=42&installation_id=43`
  );
  expect((await handle(invalid)).status).toBe(400);
  expect(workspace).toHaveBeenCalledTimes(1);
});

test("GitHub's stateless repository update relays to Ledger setup", async () => {
  const workspace = mock(async () => new Response(null, { status: 204 }));
  const handle = withGithubLedger(workspace, workspace, SITE);
  const update = await handle(
    new Request(`${API}${SETUP}?installation_id=42&setup_action=update`)
  );
  expect(update.status).toBe(302);
  expect(update.headers.get("location")).toBe(
    `${SITE}/api/ledger/github/setup?installation_id=42&setup_action=update`
  );
  expect(
    (
      await handle(
        new Request(`${API}${SETUP}?installation_id=4x&setup_action=update`)
      )
    ).status
  ).toBe(400);
  expect(
    (await handle(new Request(`${API}${SETUP}?installation_id=42`))).status
  ).toBe(204);
  expect(workspace).toHaveBeenCalledTimes(1);
});

const SECRET = "fixture-secret";
const payload = ' { "message": "é", "id": 42 }\n';
const signed = `sha256=${createHmac("sha256", SECRET).update(payload).digest("hex")}`;
const event = (signature = signed) =>
  new Request(`${API}/webhooks/github/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-github-event": "push",
      "x-github-delivery": "5ad5eb15-2de0-4154-91f7-1edbb247aa87",
      "x-hub-signature-256": signature,
    },
    body: payload,
  });

test("GitHub deliveries reach Ledger with unchanged bytes and headers even after Workspace dedupes", async () => {
  const receive = async (request: Request, path: string) => {
    expect(new URL(request.url).pathname).toBe(path);
    expect(request.headers.get("x-github-event")).toBe("push");
    expect(request.headers.get("x-github-delivery")).toBe(
      "5ad5eb15-2de0-4154-91f7-1edbb247aa87"
    );
    const bytes = new Uint8Array(await request.arrayBuffer());
    expect(new TextDecoder().decode(bytes)).toBe(payload);
    return githubSignatureMatches(
      SECRET,
      bytes,
      request.headers.get("x-hub-signature-256") ?? undefined
    );
  };
  const workspace = mock(async (request: Request) => {
    const signed = await receive(request, "/webhooks/github/events");
    return new Response(null, { status: signed ? 202 : 401 });
  });
  const ledger = mock(async (request: Request) => {
    const signed = await receive(request, "/github/events");
    return new Response(null, { status: signed ? 202 : 401 });
  });
  const handle = withGithubLedger(workspace, ledger, SITE);

  expect((await handle(event())).status).toBe(202);
  expect((await handle(event())).status).toBe(202);
  expect((await handle(event("invalid"))).status).toBe(401);
  expect(workspace).toHaveBeenCalledTimes(3);
  expect(ledger).toHaveBeenCalledTimes(3);
});

test("GitHub acknowledges only after both consumers succeed", async () => {
  const accept = async () => new Response(null, { status: 202 });
  const unavailable = async () => new Response(null, { status: 503 });
  const reject = () => {
    throw new Error("fixture ingress failure");
  };
  const ledger = mock(accept);

  expect(
    (await withGithubLedger(accept, unavailable, SITE)(event())).status
  ).toBe(503);
  expect((await withGithubLedger(accept, reject, SITE)(event())).status).toBe(
    503
  );
  expect(
    (await withGithubLedger(unavailable, ledger, SITE)(event())).status
  ).toBe(503);
  await expect(withGithubLedger(reject, ledger, SITE)(event())).rejects.toThrow(
    "fixture ingress failure"
  );
  expect(ledger).toHaveBeenCalledTimes(2);
});
