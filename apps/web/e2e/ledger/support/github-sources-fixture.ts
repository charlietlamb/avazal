import type { Page } from "@playwright/test";
import type { Source } from "@/ledger/api/contract/source";
import {
  appSource,
  catalogOf,
  type GitHubInstallation,
  githubSourceId,
  targetPage,
  webhookSource,
} from "./source-fixtures";

const API = "**/api/ledger/v1";
const PROVIDER_URL =
  "https://github.com/apps/avazal/installations/new?state=ledger_fixture";

const VERIFY_URL =
  "https://github.com/login/oauth/authorize?state=ledger_fixture";

export const GITHUB_INSTALLATION: GitHubInstallation = {
  account: "example-engineering",
  installationId: "123",
  manageUrl:
    "https://github.com/organizations/example-engineering/settings/installations/123",
  repositories: 2,
  status: "waiting",
};

const WEBHOOK = webhookSource(
  { id: "src_fixture", name: "Engineering events", status: "waiting" },
  "github"
);

const REPOS = [
  { id: "r_api", name: "api", recorded: true },
  { id: "r_web", name: "web", recorded: true },
];

export async function useGitHubSourcesFixture(
  page: Page,
  {
    connections = [],
    configured = true,
    manualWebhook = false,
    member = false,
    extra = [],
  }: {
    readonly connections?: readonly GitHubInstallation[];
    readonly configured?: boolean;
    readonly manualWebhook?: boolean;
    readonly member?: boolean;
    readonly extra?: readonly Source[];
  } = {}
) {
  let installations = connections;
  let webhook: Source | undefined = manualWebhook ? WEBHOOK : undefined;
  const disconnections: unknown[] = [];
  const sources = (): Source[] => [
    ...installations.map(appSource),
    ...(webhook ? [webhook] : []),
    ...extra,
  ];
  await page.route(`${API}/sources.catalog`, (route) =>
    route.fulfill({
      json: catalogOf("webhook", ...(configured ? (["github"] as const) : [])),
    })
  );
  await page.route(`${API}/sources.connect`, (route) => {
    const { id } = route.request().postDataJSON();
    if (id && !sources().some((source) => source.id === id)) {
      return route.fulfill({
        status: 404,
        json: { _tag: "SourceNotFound", hint: "No such source" },
      });
    }
    return route.fulfill({ json: { url: id ? VERIFY_URL : PROVIDER_URL } });
  });
  await page.route(`${API}/sources.disconnect`, (route) => {
    const payload = route.request().postDataJSON();
    disconnections.push(payload);
    installations = installations.map((connection) =>
      githubSourceId(connection.installationId) === payload.id
        ? { ...connection, status: "disconnected", repositories: 0 }
        : connection
    );
    return route.fulfill({ json: payload });
  });
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: sources() } })
  );
  await page.route(`${API}/sources.get`, (route) => {
    const { id } = route.request().postDataJSON();
    const source = sources().find((candidate) => candidate.id === id);
    return source
      ? route.fulfill({ json: source })
      : route.fulfill({ status: 404, json: { _tag: "SourceNotFound" } });
  });
  await page.route(`${API}/targets.list`, (route) =>
    route.fulfill({ json: targetPage(REPOS) })
  );
  await page.route(`${API}/targets.set`, (route) =>
    route.fulfill({ json: route.request().postDataJSON() })
  );
  await page.route(`${API}/deliveries.list`, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } })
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
  const landing = (id: string) =>
    new URL(`/sources?github=connected&source=${id}`, page.url()).href;
  await page.route(VERIFY_URL, (route) => {
    installations = installations.map((item) =>
      item.installationId === GITHUB_INSTALLATION.installationId
        ? { ...item, repositories: 3, status: "waiting" }
        : item
    );
    return route.fulfill({
      status: 303,
      headers: {
        location: landing(githubSourceId(GITHUB_INSTALLATION.installationId)),
      },
    });
  });
  await page.route(PROVIDER_URL, (route) => {
    installations = [GITHUB_INSTALLATION];
    return route.fulfill({
      status: 303,
      headers: {
        location: landing(githubSourceId(GITHUB_INSTALLATION.installationId)),
      },
    });
  });
  return disconnections;
}
