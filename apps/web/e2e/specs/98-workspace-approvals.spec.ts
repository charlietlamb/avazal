import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { approvalPath } from "@avazal/schema/public/endpoints";
import { expect, test } from "@playwright/test";

const APPROVAL_ROW = /Workspace approval/;
const OPEN_WORKSPACE = /Open in Workspace/;
const DONE = /^Done(?: E)?$/;
const APPROVE = /Approve/;
const provider = process.env.OPENAI_API_URL;
const question = "Publish the example draft?";
const draft = "Example draft for review";
const runProcess = promisify(execFile);
const runnerSource = `
  const [path, data] = process.argv.slice(1);
  const { AVAZAL_APPROVAL_API_KEY, AVAZAL_APPROVAL_URL } = process.env;
  const response = await fetch(new URL(path, AVAZAL_APPROVAL_URL), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + AVAZAL_APPROVAL_API_KEY,
    },
    body: data,
  });
  process.stdout.write(JSON.stringify({
    status: response.status,
    body: await response.json(),
  }));
`;

test.skip(
  process.env.E2E_CODEX_APPROVALS !== "1" ||
    process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !provider?.startsWith("http://127.0.0.1:"),
  "requires E2E_LEDGER_LIVE=1 and E2E_CODEX_APPROVALS=1"
);

test("a launched runner's approval opens in Workspace and leaves the Inbox after the owner decides", async ({
  page,
}, info) => {
  info.setTimeout(120_000);
  const target = new URL(provider ?? "");
  let environment: Record<string, string> | undefined;
  const fixture = createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/v1/agents/sessions") {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      const launch = JSON.parse(Buffer.concat(chunks).toString()) as {
        environment: { env: Record<string, string> };
      };
      environment = launch.environment.env;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ id: "sess_approval_browser" }));
    } else if (
      req.url?.startsWith("/v1/agents/sessions/sess_approval_browser/events")
    ) {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.flushHeaders();
    } else {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ data: [], has_more: false, last_id: null }));
    }
  });
  await new Promise<void>((resolve, reject) => {
    fixture.once("error", reject);
    fixture.listen(Number(target.port), target.hostname, resolve);
  });
  try {
    const connection = await page.request.post("/v1/agents/connections", {
      data: { _tag: "PasteKey", key: "sk-proj-browser-fixture", shared: false },
    });
    expect(connection.status(), await connection.text()).toBe(201);
    const start = await page.request.post("/v1/agents/runs", {
      data: {
        connectionId: (await connection.json()).id,
        targetId: null,
        source: { _tag: "Direct" },
        bound: false,
        prompt: "Prepare the example draft.",
      },
    });
    expect(start.status(), await start.text()).toBe(201);
    const { id: runId } = await start.json();
    await expect.poll(() => environment !== undefined).toBe(true);
    const key = environment?.AVAZAL_APPROVAL_API_KEY;
    const origin = environment?.AVAZAL_APPROVAL_URL;
    const owner = environment?.AVAZAL_APPROVAL_OWNER_ID;
    expect(origin).toBe(process.env.AUTH_SERVER_URL);
    if (!(key && origin && owner)) {
      throw new Error(
        "The Codex launch did not provide the expected approval access"
      );
    }
    const runner = async (
      action: Parameters<typeof approvalPath>[0],
      data: object
    ) => {
      const { stdout } = await runProcess(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          runnerSource,
          approvalPath(action),
          JSON.stringify(data),
        ],
        { env: { ...environment, NODE_OPTIONS: process.env.NODE_OPTIONS } }
      );
      return JSON.parse(stdout);
    };
    const request = {
      question,
      action: { tool: "documents_save", input: { title: draft } },
      approval: {
        requestId: "publish-example",
        approver: owner,
        blocker: true,
      },
    };
    const created = await runner("create", request);
    expect(created.status).toBe(200);
    expect(await runner("create", request)).toEqual(created);
    const { askId } = created.body;

    await page.goto("/inbox");
    const row = page.getByRole("link", { name: APPROVAL_ROW });
    await row.click();
    const open = page.getByRole("link", { name: OPEN_WORKSPACE });
    await expect(open).toHaveAttribute(
      "href",
      new RegExp(`/w/agents\\?run=${runId}$`)
    );
    await expect(page.getByText(question)).toHaveCount(0);
    await expect(page.getByText(draft)).toHaveCount(0);
    await expect(page.getByRole("button", { name: DONE })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("ledger-approval.png") });

    const [workspace] = await Promise.all([
      page.waitForEvent("popup"),
      open.click(),
    ]);
    const card = workspace
      .getByRole("region", { name: "Question" })
      .filter({ hasText: question });
    await expect(card.getByText(draft, { exact: false })).toBeVisible();
    await card.screenshot({
      path: info.outputPath("workspace-approval-pending.png"),
    });
    await card.getByRole("button", { name: APPROVE }).click();
    await expect(card.getByRole("button", { name: APPROVE })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await card.screenshot({
      path: info.outputPath("workspace-approval-decided.png"),
    });

    const status = await runner("status", { id: askId });
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({ status: "approved" });
    await page.goto("/inbox");
    await expect(row).toHaveCount(0);

    const unneeded = await runner("create", {
      ...request,
      approval: { ...request.approval, requestId: "withdraw-example" },
    });
    expect(unneeded).toMatchObject({
      status: 200,
      body: { status: "pending" },
    });
    const withdrawal = { id: unneeded.body.askId };
    await page.reload();
    await expect(row).toBeVisible();
    expect((await runner("withdraw", withdrawal)).status).toBe(200);
    expect((await runner("withdraw", withdrawal)).status).toBe(200);
    expect(await runner("status", withdrawal)).toMatchObject({
      status: 200,
      body: { status: "withdrawn" },
    });
    await page.reload();
    await expect(row).toHaveCount(0);
  } finally {
    fixture.closeAllConnections();
    await new Promise<void>((resolve) => fixture.close(() => resolve()));
  }
});
