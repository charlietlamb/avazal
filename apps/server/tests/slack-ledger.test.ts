import { expect, mock, test } from "bun:test";
import { withSlackLedger } from "../src/routes/slack-ledger";

const API = "https://api.avazal.com";
const body = '{"type":"event_callback","event_id":"Ev1"}';
const delivery = () =>
  new Request(`${API}/webhooks/slack/events`, {
    method: "POST",
    headers: {
      "x-slack-signature": "v0=fixture",
      "x-slack-request-timestamp": "1700000000",
    },
    body,
  });
const ok = () => new Response("{}", { status: 200 });

test("Slack deliveries reach the Ledger with the same bytes and signature", async () => {
  const seen: Request[] = [];
  const ledger = mock((request: Request) => {
    seen.push(request);
    return Promise.resolve(new Response("{}", { status: 202 }));
  });
  const workspace = mock(async (request: Request) => {
    expect(await request.text()).toBe(body);
    return ok();
  });
  const response = await withSlackLedger(workspace, ledger)(delivery());
  expect(response.status).toBe(200);
  const [forwarded] = seen;
  expect(new URL(forwarded?.url ?? "").pathname).toBe("/webhooks/slack/events");
  expect(forwarded?.headers.get("x-slack-signature")).toBe("v0=fixture");
  expect(await forwarded?.text()).toBe(body);
});

test("Only a retryable Ledger failure asks Slack to retry", async () => {
  const status = async (ledgerStatus: number | "throws") => {
    const ledger = () =>
      ledgerStatus === "throws"
        ? Promise.reject(new Error("down"))
        : Promise.resolve(new Response(null, { status: ledgerStatus }));
    return (await withSlackLedger(async () => ok(), ledger)(delivery())).status;
  };
  expect(await status(401)).toBe(200);
  expect(await status(404)).toBe(200);
  expect(await status(429)).toBe(503);
  expect(await status(503)).toBe(503);
  expect(await status("throws")).toBe(503);
});

test("Other Slack requests skip the Ledger and a refused delivery keeps the Workspace answer", async () => {
  const ledger = mock(async () => ok());
  const handle = withSlackLedger(
    async () => new Response(null, { status: 401 }),
    ledger
  );
  expect(
    (await handle(new Request(`${API}/webhooks/slack/interactivity`))).status
  ).toBe(401);
  expect((await handle(delivery())).status).toBe(401);
  expect(ledger).toHaveBeenCalledTimes(1);
});
