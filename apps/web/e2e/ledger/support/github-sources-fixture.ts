import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import type { Page } from "@playwright/test";
import type { GitHubConnection } from "@/ledger/api/contract/github";
import type { Source } from "@/ledger/api/contract/source";

const API = "**/api/ledger/v1";
const PROVIDER_URL =
  "https://github.com/apps/avazal/installations/new?state=ledger_fixture";

const VERIFY_URL =
  "https://github.com/login/oauth/authorize?state=ledger_fixture";

export const GITHUB_INSTALLATION: GitHubConnection = {
  account: "example-engineering",
  installationId: "123",
  manageUrl:
    "https://github.com/organizations/example-engineering/settings/installations/123",
  repositories: 2,
  status: "waiting",
};

const WEBHOOK: Source = {
  id: "src_fixture",
  name: "Engineering events",
  kind: "github",
  status: "waiting",
  enabled: true,
  owner: { name: "Fixture Admin", id: "per_fixture" },
  visibility: "workspace",
  createdAt: "2026-12-03T10:55:00.000Z",
  webhook: {
    url: "https://example.invalid/webhooks/in/src_fixture",
    fields: [],
    secretHint: "",
  },
};

export async function useGitHubSourcesFixture(
  page: Page,
  {
    connections = [],
    configured = true,
    manualWebhook = false,
    member = false,
  }: {
    readonly connections?: readonly GitHubConnection[];
    readonly configured?: boolean;
    readonly manualWebhook?: boolean;
    readonly member?: boolean;
  } = {}
) {
  let installations = connections;
  let webhook = manualWebhook ? WEBHOOK : undefined;
  const disconnections: unknown[] = [];
  await page.route(`${API}/github/status`, (route) =>
    route.fulfill({ json: { configured, connections: installations } })
  );
  await page.route(`${API}/github/start`, (route) => {
    const { installationId } = route.request().postDataJSON();
    if (
      installationId &&
      !installations.some((item) => item.installationId === installationId)
    ) {
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({
      json: { url: installationId ? VERIFY_URL : PROVIDER_URL },
    });
  });
  await page.route(`${API}/github/disconnect`, (route) => {
    const payload = route.request().postDataJSON();
    disconnections.push(payload);
    installations = installations.map((connection) =>
      connection.installationId === payload.installationId
        ? { ...connection, status: "disconnected", repositories: 0 }
        : connection
    );
    return route.fulfill({ status: 204 });
  });
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: webhook ? [webhook] : [] } })
  );
  await page.route(`${API}/sources.get`, (route) =>
    webhook ? route.fulfill({ json: webhook }) : route.fulfill({ status: 404 })
  );
  await page.route(`${API}/sources.github.repos.list`, (route) =>
    route.fulfill({
      json: {
        items: [
          { id: "r_api", name: "api", selected: true },
          { id: "r_web", name: "web", selected: true },
        ],
        scope: DEFAULT_GITHUB_SCOPE,
      },
    })
  );
  await page.route(`${API}/sources.github.repos.save`, (route) =>
    route.fulfill({ status: 204 })
  );
  await page.route(`${API}/deliveries.list`, (route) =>
    route.fulfill({ json: { items: [] } })
  );
  await page.route(`${API}/sources.remove`, async (route) => {
    const { id } = route.request().postDataJSON();
    if (!webhook || id !== webhook.id) {
      await route.fulfill({ status: 404, json: { _tag: "SourceNotFound" } });
      return;
    }
    webhook = undefined;
    await route.fulfill({ json: { id } });
  });
  if (member) {
    await page.route(`${API}/settings.get`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), role: "member" },
      });
    });
  }
  await page.route(VERIFY_URL, (route) => {
    installations = installations.map((item) =>
      item.installationId === GITHUB_INSTALLATION.installationId
        ? { ...item, repositories: 3, status: "waiting" }
        : item
    );
    return route.fulfill({
      status: 303,
      headers: {
        location: new URL("/sources?github=connected", page.url()).href,
      },
    });
  });
  await page.route(PROVIDER_URL, (route) => {
    installations = [GITHUB_INSTALLATION];
    return route.fulfill({
      status: 303,
      headers: {
        location: `${new URL(page.url()).origin}/sources?github=connected`,
      },
    });
  });
  return disconnections;
}
