import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import { expect, type Page, type Route, test } from "@playwright/test";
import type { GitHubConnection } from "@/ledger/api/contract/github";
import type { LinearTeam } from "@/ledger/api/contract/linear";
import type { SlackChannel } from "@/ledger/api/contract/slack";
import { GITHUB_INSTALLATION } from "./github-sources-fixture";

const API = "**/api/ledger/v1";
const SLACK_AUTHORIZE = "https://slack.com/oauth/v2/authorize?state=e2e";
const GITHUB_INSTALL =
  "https://github.com/apps/avazal/installations/new?state=e2e";
const LINEAR_CONNECT = "**/api/ledger/linear/connect";
const RESOURCE_ERROR = /Failed to load resource/;

export const LOADED = 60_000;

export const CHANNELS: readonly SlackChannel[] = [
  { id: "C_ENG", name: "eng", memberCount: 14 },
  { id: "C_RELEASES", name: "releases", memberCount: 9 },
  { id: "C_DEPLOYS", name: "deploys", memberCount: 6 },
  { id: "C_INCIDENTS", name: "incidents", memberCount: 11 },
  { id: "C_GENERAL", name: "general", memberCount: 31 },
  { id: "C_RANDOM", name: "random", memberCount: 29 },
  { id: "C_DESIGN", name: "design", memberCount: 3 },
];

export const TEAMS: readonly LinearTeam[] = [
  { id: "t_ava", key: "AVA", name: "Avazal", issueCount: 12, selected: true },
  { id: "t_des", key: "DES", name: "Design", issueCount: 4, selected: true },
  { id: "t_led", key: "LED", name: "Ledger", issueCount: 9, selected: true },
];

const REPOS = Array.from({ length: 12 }, (_, index) => ({
  id: `r_${index}`,
  name: `acme/repo-${index}`,
  selected: true,
}));

export const SLACK_SOURCE = {
  id: "src_slack",
  name: "Acme Slack",
  kind: "slack",
  status: "waiting",
  enabled: true,
  owner: { name: "Fixture Admin", id: "per_fixture" },
  visibility: "workspace",
  createdAt: "2026-12-06T10:00:00.000Z",
  webhook: { url: "https://example.invalid/slack", fields: [], secretHint: "" },
};

const LINEAR_CONNECTION = {
  organizationId: "lin_acme",
  name: "Acme",
  urlKey: "acme",
  status: "waiting",
};

export const LIVE_GITHUB: GitHubConnection = {
  ...GITHUB_INSTALLATION,
  account: "acme-inc",
  status: "live",
};

export type Provider = "slack" | "github" | "linear";

interface Saved {
  readonly body: unknown;
  readonly path: string;
}

export interface OnboardingOptions {
  readonly channelDelayMs?: number;
  readonly channelFailures?: number;
  readonly channels?: readonly SlackChannel[];
  readonly github?: readonly GitHubConnection[];
  readonly githubPage?: boolean;
  readonly member?: boolean;
  readonly outcomes?: Partial<Record<Provider, string>>;
  readonly saveFailures?: number;
  readonly slackStartStatus?: number;
  readonly sources?: readonly unknown[];
  readonly teams?: readonly LinearTeam[];
}

const catalogOf = async (
  route: Route,
  attempts = 3
): Promise<{ items: unknown[] }> => {
  const response = await route.fetch();
  return response.ok() || attempts <= 1
    ? response.json()
    : catalogOf(route, attempts - 1);
};

const back = (page: Page, path: string) =>
  `${new URL(page.url()).origin}${path}`;

const DEFAULT_OUTCOMES: Record<Provider, string> = {
  slack: "connected",
  github: "approval",
  linear: "connected",
};

export async function useOnboardingFixture(
  page: Page,
  options: OnboardingOptions = {}
) {
  const outcomes = { ...DEFAULT_OUTCOMES, ...options.outcomes };
  const state = {
    sources: [...(options.sources ?? [])],
    github: [...(options.github ?? [])],
    linear: [] as unknown[],
    saved: [] as Saved[],
    errors: [] as string[],
    channelFailures: options.channelFailures ?? 0,
    saveFailures: options.saveFailures ?? 0,
  };
  page.on("pageerror", (error) => state.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !RESOURCE_ERROR.test(message.text())) {
      state.errors.push(message.text());
    }
  });
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: state.sources } })
  );
  await page.route(`${API}/sources.catalog`, async (route) => {
    const { items } = await catalogOf(route);
    const slack = { id: "cat_slack", kind: "slack", name: "Slack" };
    await route.fulfill({
      json: { items: [...items, { ...slack, description: "" }] },
    });
  });
  await page.route(`${API}/sources.get`, (route) => {
    const { id } = route.request().postDataJSON();
    const source = state.sources.find(
      (item) => (item as { id: string }).id === id
    );
    return source === undefined
      ? route.fulfill({ status: 404, json: {} })
      : route.fulfill({ json: source });
  });
  await page.route(`${API}/github/status`, (route) =>
    route.fulfill({
      json: { configured: true, connections: state.github },
    })
  );
  await page.route(`${API}/linear/status`, (route) =>
    route.fulfill({ json: { configured: true, connections: state.linear } })
  );
  await page.route(`${API}/slack/start`, (route) =>
    options.slackStartStatus === undefined
      ? route.fulfill({ json: { url: SLACK_AUTHORIZE } })
      : route.fulfill({ status: options.slackStartStatus, json: {} })
  );
  await page.route(`${API}/github/start`, (route) =>
    route.fulfill({ json: { url: GITHUB_INSTALL } })
  );
  await page.route(SLACK_AUTHORIZE, (route) => {
    if (outcomes.slack === "connected") {
      state.sources = [...state.sources, SLACK_SOURCE];
    }
    return route.fulfill({
      status: 303,
      headers: {
        location: back(
          page,
          `/sources?slack=${outcomes.slack}&source=src_slack`
        ),
      },
    });
  });
  await page.route(GITHUB_INSTALL, (route) => {
    if (options.githubPage) {
      return route.fulfill({
        contentType: "text/html",
        body: "<title>GitHub</title><h1>Install Avazal</h1>",
      });
    }
    if (outcomes.github === "connected") {
      state.github = [
        ...state.github.filter(
          ({ installationId }) => installationId !== LIVE_GITHUB.installationId
        ),
        LIVE_GITHUB,
      ];
    }
    const path =
      outcomes.github === "connected"
        ? `/sources/github/${LIVE_GITHUB.installationId}?github=connected`
        : `/sources?github=${outcomes.github}`;
    return route.fulfill({
      status: 303,
      headers: { location: back(page, path) },
    });
  });
  await page.route(LINEAR_CONNECT, (route) => {
    if (outcomes.linear === "connected") {
      state.linear = [LINEAR_CONNECTION];
    }
    return route.fulfill({
      status: 303,
      headers: {
        location: back(
          page,
          `/sources?linear=${outcomes.linear}&organization=lin_acme`
        ),
      },
    });
  });
  await page.route(`${API}/sources.slack.channels.list`, async (route) => {
    if (options.channelDelayMs !== undefined) {
      await new Promise((resolve) =>
        setTimeout(resolve, options.channelDelayMs)
      );
    }
    if (state.channelFailures > 0) {
      state.channelFailures -= 1;
      return route.fulfill({ status: 500, json: {} });
    }
    return route.fulfill({ json: { items: options.channels ?? CHANNELS } });
  });
  await page.route(`${API}/sources.linear.teams.list`, (route) =>
    route.fulfill({ json: { items: options.teams ?? TEAMS } })
  );
  await page.route(`${API}/sources.github.repos.list`, (route) =>
    route.fulfill({ json: { items: REPOS, scope: DEFAULT_GITHUB_SCOPE } })
  );
  for (const path of [
    "sources.slack.channels.save",
    "sources.linear.teams.save",
    "sources.github.repos.save",
  ]) {
    await page.route(`${API}/${path}`, (route) => {
      if (state.saveFailures > 0) {
        state.saveFailures -= 1;
        return route.fulfill({ status: 500, json: {} });
      }
      state.saved.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({ json: {} });
    });
  }
  if (options.member) {
    await page.route(`${API}/settings.get`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), role: "member" },
      });
    });
  }
  return state;
}

export const dialog = (page: Page) => page.getByRole("dialog");

export const shot = async (page: Page, name: string) => {
  const path = test.info().outputPath(`${name}.png`);
  await page.screenshot({ path, animations: "disabled" });
  await test.info().attach(name, { path, contentType: "image/png" });
};

export const freshOnboarding = (page: Page, theme = "dark") =>
  page.addInitScript((value) => {
    localStorage.setItem("theme", value);
    if (sessionStorage.getItem("e2e.fresh") === null) {
      sessionStorage.setItem("e2e.fresh", "1");
      localStorage.removeItem("avazal.onboarding.dismissed");
    }
  }, theme);

export const pickOnly = async (page: Page, kinds: readonly Provider[]) => {
  const pick = dialog(page);
  await expect(
    pick.getByRole("heading", { name: "Pick your sources" })
  ).toBeVisible({ timeout: LOADED });
  for (const [kind, name] of [
    ["slack", "Slack"],
    ["github", "GitHub"],
    ["linear", "Linear"],
  ] as const) {
    if (!kinds.includes(kind)) {
      await pick.getByRole("button", { name, exact: true }).click();
    }
  }
  await pick.getByRole("button", { name: `Connect ${kinds.length}` }).click();
};

export const relayState = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("avazal.onboarding.relay"));
