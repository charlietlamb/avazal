import { expect, test } from "bun:test";
import { withLedgerHealth } from "../src/routes/ledger-health";

const API = "https://api.avazal.com";
const report =
  (body: object, status = 200) =>
  () =>
    Promise.resolve(Response.json(body, { status }));

const deep = async (
  workspace: () => Promise<Response>,
  ledger: () => Promise<Response>
) => {
  const response = await withLedgerHealth(
    workspace,
    ledger
  )(new Request(`${API}/healthz/deep`));
  return { status: response.status, body: await response.json() };
};

test("deep health reports the Workspace and the Ledger together", async () => {
  expect(
    await deep(
      report({ ok: true, revision: "abc", database: true }),
      report({ ok: true, revision: "abc", jev: "ok" })
    )
  ).toEqual({
    status: 200,
    body: {
      ok: true,
      revision: "abc",
      database: true,
      ledger: { ok: true, revision: "abc", jev: "ok" },
    },
  });
});

test("deep health fails when either side fails", async () => {
  const down = await deep(report({ ok: true, revision: "abc" }), () =>
    Promise.resolve(new Response("ledger is unavailable", { status: 503 }))
  );
  expect(down).toEqual({
    status: 503,
    body: { ok: false, revision: "abc", ledger: { ok: false, status: 503 } },
  });
  expect(
    (await deep(report({ ok: false }, 503), report({ ok: true }))).status
  ).toBe(503);
});

test("other paths skip the Ledger", async () => {
  const response = await withLedgerHealth(report({ ok: true }), () => {
    throw new Error("ledger called");
  })(new Request(`${API}/healthz`));
  expect(response.status).toBe(200);
});
