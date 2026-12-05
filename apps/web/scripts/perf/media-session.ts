import type { BrowserContext, CDPSession, Page } from "@playwright/test";

export const BASE = process.env.E2E_WEB_URL ?? "http://127.0.0.1:3075";
const CONTROL = process.env.E2E_SLACK_CONTROL_URL;
export const STEP_MS = 120_000;
const CLIENT_RTT_MS = Number(process.env.PERF_CLIENT_RTT_MS ?? 40);
const CLIENT_MBPS = Number(process.env.PERF_CLIENT_MBPS ?? 50);

export const log = (line: string) => console.log(`[media] ${line}`);

export const requireControl = () => {
  if (CONTROL === undefined) {
    throw new Error("needs the Slack fake: run with E2E_SLACK_PORT set");
  }
  return CONTROL;
};

export const clientConditions = `client RTT ${CLIENT_RTT_MS} ms at ${CLIENT_MBPS} Mbps`;

export const within = <A>(work: Promise<A>, ms: number) =>
  Promise.race([
    work.catch((error: unknown) => {
      log(`gave up: ${String(error).split("\n")[0]}`);
      return;
    }),
    new Promise<undefined>((resolve) =>
      setTimeout(() => resolve(undefined), ms)
    ),
  ]);

export const control = async <A>(path: string, body: unknown): Promise<A> => {
  const response = await fetch(`${requireControl()}${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(STEP_MS),
  });
  if (!response.ok) {
    throw new Error(`Slack control ${path} failed: ${response.status}`);
  }
  return response.json() as Promise<A>;
};

export const slackCalls = async (method: string) => {
  const response = await fetch(`${requireControl()}/requests`, {
    signal: AbortSignal.timeout(STEP_MS),
  });
  if (!response.ok) {
    throw new Error(`Slack request log failed: ${response.status}`);
  }
  const calls = (await response.json()) as readonly { method: string }[];
  return calls.filter((call) => call.method === method).length;
};

export const throttle = (cdp: CDPSession) =>
  cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: CLIENT_RTT_MS,
    downloadThroughput: (CLIENT_MBPS * 1024 * 1024) / 8,
    uploadThroughput: (10 * 1024 * 1024) / 8,
  });

export const openChannel = async (
  page: Page,
  workspaceId: string,
  name: string
) => {
  const link = page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: new RegExp(`^${name}( \\d+)?$`) });
  if ((await link.count()) === 0) {
    await page.goto(`/w/chat?workspace=${workspaceId}`);
  }
  await link.waitFor({ timeout: STEP_MS });
  await link.click();
};

export const signInSlack = async (page: Page) => {
  await page.goto("/", { timeout: STEP_MS });
  const status = await page.evaluate(
    async () => (await fetch("/api/dev/sign-in", { method: "POST" })).status
  );
  if (status !== 200) {
    throw new Error(`dev sign-in failed: ${status}`);
  }
  await page.goto("/", { timeout: STEP_MS });
  const started = await page.evaluate(async () => {
    const response = await fetch("/api/auth/oauth2/link", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "slack", callbackURL: "/w/chat" }),
    });
    if (!response.ok) {
      throw new Error(`Slack link failed: ${response.status}`);
    }
    return (await response.json()) as { readonly url: string };
  });
  const consent = await fetch(started.url, { redirect: "manual" });
  const callback = consent.headers.get("location");
  if (callback === null) {
    throw new Error(`Slack consent did not redirect: ${consent.status}`);
  }
  await page.goto(callback);
  let workspaceId = "";
  const deadline = Date.now() + STEP_MS;
  while (workspaceId === "" && Date.now() < deadline) {
    workspaceId = await page.evaluate(async () => {
      const response = await fetch("/v1/chat/workspaces");
      if (!response.ok) {
        throw new Error(`Slack workspace lookup failed: ${response.status}`);
      }
      const rows = (await response.json()) as readonly {
        workspace: { id: string; provider: string };
      }[];
      return (
        rows.find((row) => row.workspace.provider === "slack")?.workspace.id ??
        ""
      );
    });
    if (workspaceId === "") {
      await page.waitForTimeout(500);
    }
  }
  if (workspaceId === "") {
    throw new Error("Slack workspace not found before timeout");
  }
  await page.evaluate(async (path) => {
    const response = await fetch(path, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "all" }),
    });
    if (!response.ok) {
      throw new Error(`Slack import failed: ${response.status}`);
    }
  }, `/v1/chat/workspaces/${workspaceId}/import`);
  return workspaceId;
};

export const signIn = async (context: BrowserContext, firstImage: string) => {
  const page = await context.newPage();
  const workspaceId = await signInSlack(page);
  await page.goto(`/w/chat?workspace=${workspaceId}`);
  await openChannel(page, workspaceId, "general");
  await page.locator(`img[alt="${firstImage}"]`).waitFor({ timeout: STEP_MS });
  await page.close();
  return workspaceId;
};
