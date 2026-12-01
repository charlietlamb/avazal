import {
  AGENT_KEYS_PATH,
  type CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import type {
  Access,
  ConnectionAccessKind,
} from "@avazal/schema/agents/connections/access";
import { Connection } from "@avazal/schema/agents/connections/connection";
import {
  CONNECTIONS_PATH,
  OAUTH_PATH,
} from "@avazal/schema/agents/connections/connections-api";
import { Device } from "@avazal/schema/agents/devices/device";
import { DEVICES_PATH } from "@avazal/schema/agents/devices/devices-api";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { routesOf } from "@avazal/schema/agents/runs/routes";
import { RunView } from "@avazal/schema/agents/runs/run";
import {
  RUNS_PATH,
  RunSnapshot,
  runEventsPath,
} from "@avazal/schema/agents/runs/runs-api";
import type { ObjectSchema } from "@avazal/schema/public/catalog";
import {
  operationsListed,
  toolCallFor,
} from "@avazal/schema/public/mcp-tool-schema";
import { expect, type Page } from "@playwright/test";
import { Option, Schema } from "effect";

export const removeAllKeys = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/v1/agents/connections", {
      credentials: "include",
    });
    const keys = (await response.json()) as { id: string; mine: boolean }[];
    for (const key of keys.filter(({ mine }) => mine)) {
      await fetch(`/v1/agents/connections/${key.id}`, {
        method: "DELETE",
        credentials: "include",
      });
    }
  });

export const openConnect = async (page: Page) => {
  await page.goto("/settings/coding-agents");
  await page.getByRole("button", { name: "Connect an agent" }).click();
  return page.getByRole("dialog");
};

export const chooseRoute = async (
  page: Page,
  harness: HarnessId,
  access?: ConnectionAccessKind
) => {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Agent" }).click();
  await page
    .getByRole("option", { name: HARNESS_INFO[harness].name, exact: true })
    .click();
  if (access !== undefined && routesOf(harness).length > 1) {
    await dialog.locator(`[data-route="${harness}.${access}"]`).click();
  }
  return dialog;
};

export const connectFakeAgent = async (page: Page) => {
  await page.goto("/agents");
  await removeAllKeys(page);
  await openConnect(page);
  const connect = await chooseRoute(page, "capy");
  await connect.getByLabel("API key").fill("fake_e2e_key_1234");
  await connect.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(connect).toHaveCount(0);
  await page.goto("/agents");
};

export const ensureFakeKey = (page: Page) =>
  page.evaluate(async () => {
    const keys: { harness: string }[] = await (
      await fetch("/v1/agents/connections", { credentials: "include" })
    ).json();
    if (!keys.some(({ harness }) => harness === "fake")) {
      await fetch("/v1/agents/connections", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          _tag: "PasteKey",
          key: "fake_e2e_key_1234",
          shared: false,
        }),
      });
    }
  });

export const encodeConnection = Schema.encodeSync(Connection);

export const connection = (
  harness: HarnessId,
  access: Access,
  fields: Partial<Connection> = {}
): Connection => ({
  id: AgentConnectionId.make(`acred_e2e_${harness}_${access._tag}`),
  provider: HARNESS_INFO[harness].provider,
  harness,
  access,
  label: "E2E",
  principal: "e2e@avazal.com",
  shared: false,
  mine: true,
  status: "ok",
  targets: [{ id: "acme/demo", label: "acme/demo" }],
  createdAt: new Date(),
  ...fields,
});

export const serveConnections = (
  page: Page,
  list: () => readonly Connection[]
) =>
  page.route(`**${CONNECTIONS_PATH}`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: list().map((item) => encodeConnection(item)) })
      : route.fallback()
  );

const encodeDevice = Schema.encodeSync(Device);

export const serveDevices = (page: Page, list: readonly Device[]) =>
  page.route(`**${DEVICES_PATH}`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: list.map((item) => encodeDevice(item)) })
      : route.fallback()
  );

const encodeRun = Schema.encodeSync(RunView);
const encodeSnapshot = Schema.encodeSync(RunSnapshot);

export const serveRuns = (page: Page, runs: readonly RunView[]) =>
  page.route(`**${RUNS_PATH}**`, (route) => {
    const { pathname } = new URL(route.request().url());
    const run = runs.find(({ id }) =>
      pathname.startsWith(`${RUNS_PATH}/${id}`)
    );
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    if (pathname === RUNS_PATH) {
      return route.fulfill({ json: runs.map((item) => encodeRun(item)) });
    }
    if (run === undefined) {
      return route.fallback();
    }
    return pathname === runEventsPath(run.id)
      ? route.fulfill({ contentType: "text/event-stream", body: "" })
      : route.fulfill({ json: encodeSnapshot({ run, events: [] }) });
  });

export const MCP_HEADERS = {
  accept: "application/json, text/event-stream",
  "content-type": "application/json",
};

export const mintKey = async (page: Page, scopes: readonly AgentScope[]) => {
  const response = await page.request.post(AGENT_KEYS_PATH, {
    data: { name: `e2e ${Date.now()}`, scopes, expiresInDays: 1 },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as CreatedAgentKey).secret;
};

export const mcp = async <A>(
  page: Page,
  secret: string,
  method: string,
  params: object = {}
) => {
  const response = await page.request.post("/mcp", {
    headers: { ...MCP_HEADERS, authorization: `Bearer ${secret}` },
    data: { jsonrpc: "2.0", id: 1, method, params },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body = (await response.json()) as { result: A; error?: unknown };
  expect(body.error).toBeUndefined();
  return body.result;
};

/* The operations the key's workflow tools expose, by operation name. */
export const mcpOperations = async (page: Page, secret: string) => {
  const result = await mcp<{
    tools: { name: string; inputSchema: ObjectSchema }[];
  }>(page, secret, "tools/list");
  return result.tools.flatMap(operationsListed);
};

/* Runs an operation through the workflow tool and action that reach it. */
export const operationResult = async (
  page: Page,
  secret: string,
  operation: string,
  args: object
) => {
  const call = Option.getOrThrowWith(
    toolCallFor(operation, args as Record<string, unknown>),
    () => new Error(`no MCP tool runs ${operation}`)
  );
  return await mcp<{ isError: boolean; content: { text: string }[] }>(
    page,
    secret,
    "tools/call",
    call
  );
};

export const callOperation = async <A>(
  page: Page,
  secret: string,
  operation: string,
  args: object
) => {
  const result = await operationResult(page, secret, operation, args);
  expect(result.isError, result.content[0]?.text).toBe(false);
  return JSON.parse(result.content[0]?.text ?? "null") as A;
};

export const SIGN_IN_URL = "https://hoplite.example/oauth/authorize?state=e2e";

export const serveSignIn = async (page: Page) => {
  await page.route(`**${OAUTH_PATH}`, (route) =>
    route.fulfill({ json: { url: SIGN_IN_URL } })
  );
  await page
    .context()
    .route("https://hoplite.example/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<p>Hoplite</p>" })
    );
};
