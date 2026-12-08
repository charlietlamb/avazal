import { createServer } from "node:http";
import { approvalPath } from "@avazal/schema/public/endpoints";
import { expect, test } from "@playwright/test";

const APPROVAL_ROW = /Workspace approval/;
const OPEN_WORKSPACE = /Open in Workspace/;
const DONE = /^Done(?: E)?$/;
const APPROVE = /Approve/;
const provider = process.env.OPENAI_API_URL;
const question = "Publish the example draft?";
const draft = "Example draft for review";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !provider?.startsWith("http://127.0.0.1:"),
  "requires the live Ledger stack and a loopback Codex fixture origin"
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
    const key = environment?.AVAZAL_APPROVAL_API_KEY;
    const origin = environment?.AVAZAL_APPROVAL_URL;
    const owner = environment?.AVAZAL_APPROVAL_OWNER_ID;
    if (!(key && origin && owner && origin === process.env.AUTH_SERVER_URL)) {
      throw new Error(
        "The Codex launch did not provide the expected approval access"
      );
    }
    const runner = (action: "create" | "status", data: object) =>
      fetch(new URL(approvalPath(action), origin), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(data),
      });
    const created = await runner("create", {
      question,
      action: { tool: "documents_save", input: { title: draft } },
      approval: {
        requestId: "publish-example",
        approver: owner,
        blocker: true,
      },
    });
    expect(created.status).toBe(200);
    const { askId } = await created.json();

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
    expect(await status.json()).toMatchObject({ status: "approved" });
    await page.goto("/inbox");
    await expect(row).toHaveCount(0);
  } finally {
    fixture.closeAllConnections();
    await new Promise<void>((resolve) => fixture.close(() => resolve()));
  }
});
