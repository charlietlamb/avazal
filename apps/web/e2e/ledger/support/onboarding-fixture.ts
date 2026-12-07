import { expect, type Page, test } from "@playwright/test";
import type { Source, Target } from "@/ledger/api/contract/source";
import { GITHUB_INSTALLATION } from "./github-sources-fixture";
import {
  appSource,
  catalogOf,
  type GitHubInstallation,
  githubSourceId,
  linearSource,
  slackSource,
  targetPage,
} from "./source-fixtures";

const API = "**/api/ledger/v1";
const SLACK_AUTHORIZE = "https://slack.com/oauth/v2/authorize?state=e2e";
const GITHUB_INSTALL =
  "https://github.com/apps/avazal/installations/new?state=e2e";
const LINEAR_CONNECT = "**/api/ledger/linear/connect";
const LINEAR_PATH = "/api/ledger/linear/connect";
const RESOURCE_ERROR = /Failed to load resource/;

export const LOADED = 60_000;

const channel = (id: string, name: string, members: number): Target => ({
  id: `C_${id}`,
  name,
  members,
  recorded: false,
});

export const CHANNELS: readonly Target[] = [
  channel("ENG", "eng", 14),
  channel("RELEASES", "releases", 9),
  channel("DEPLOYS", "deploys", 6),
  channel("INCIDENTS", "incidents", 11),
  channel("GENERAL", "general", 31),
  channel("RANDOM", "random", 29),
  channel("DESIGN", "design", 3),
];

const team = (key: string, name: string, issues: number): Target => ({
  id: `t_${key.toLowerCase().slice(0, 3)}`,
  key,
  name,
  issues,
  recorded: true,
});

export const TEAMS: readonly Target[] = [
  team("AVA", "Avazal", 12),
  team("DES", "Design", 4),
  team("LED", "Ledger", 9),
];

const REPOS: readonly Target[] = Array.from({ length: 12 }, (_, index) => ({
  id: `r_${index}`,
  name: `acme/repo-${index}`,
  recorded: true,
}));

export const SLACK_SOURCE = slackSource({
  id: "src_slack",
  name: "Acme Slack",
  status: "waiting",
});

const LINEAR_SOURCE = linearSource({
  organizationId: "lin_acme",
  name: "Acme",
  status: "waiting",
});

export const LIVE_GITHUB: GitHubInstallation = {
  ...GITHUB_INSTALLATION,
  account: "acme-inc",
  status: "live",
};

export type Provider = "slack" | "github" | "linear";

interface Saved {
  readonly body: unknown;
  readonly kind: Provider;
}

export interface OnboardingOptions {
  readonly channelDelayMs?: number;
  readonly channelFailures?: number;
  readonly channels?: readonly Target[];
  readonly github?: readonly GitHubInstallation[];
  readonly githubPage?: boolean;
  readonly member?: boolean;
  readonly outcomes?: Partial<Record<Provider, string>>;
  readonly saveFailures?: number;
  readonly slackStartStatus?: number;
  readonly sources?: readonly Source[];
  readonly teams?: readonly Target[];
}

const back = (page: Page, path: string) =>
  `${new URL(page.url()).origin}${path}`;

const DEFAULT_OUTCOMES: Record<Provider, string> = {
  slack: "connected",
  github: "approval",
  linear: "connected",
};

const providerOf = (sourceId: string): Provider => {
  if (sourceId === SLACK_SOURCE.id) {
    return "slack";
  }
  return sourceId.startsWith("src_gh_") ? "github" : "linear";
};

export async function useOnboardingFixture(
  page: Page,
  options: OnboardingOptions = {}
) {
  const outcomes = { ...DEFAULT_OUTCOMES, ...options.outcomes };
  const state = {
    sources: [...(options.sources ?? [])],
    github: [...(options.github ?? [])],
    linear: [] as Source[],
    saved: [] as Saved[],
    errors: [] as string[],
    channelFailures: options.channelFailures ?? 0,
    saveFailures: options.saveFailures ?? 0,
  };
  const everySource = () => [
    ...state.sources,
    ...state.github.map(appSource),
    ...state.linear,
  ];
  page.on("pageerror", (error) => state.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !RESOURCE_ERROR.test(message.text())) {
      state.errors.push(message.text());
    }
  });
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: everySource() } })
  );
  await page.route(`${API}/sources.catalog`, (route) =>
    route.fulfill({
      json: catalogOf("webhook", "github", "slack", "linear"),
    })
  );
  await page.route(`${API}/sources.get`, (route) => {
    const { id } = route.request().postDataJSON();
    const source = everySource().find((item) => item.id === id);
    return source === undefined
      ? route.fulfill({ status: 404, json: {} })
      : route.fulfill({ json: source });
  });
  await page.route(`${API}/sources.connect`, (route) => {
    const { kind } = route.request().postDataJSON();
    if (kind === "slack") {
      return options.slackStartStatus === undefined
        ? route.fulfill({ json: { url: SLACK_AUTHORIZE } })
        : route.fulfill({ status: options.slackStartStatus, json: {} });
    }
    return route.fulfill({
      json: { url: kind === "github" ? GITHUB_INSTALL : LINEAR_PATH },
    });
  });
  await page.route(SLACK_AUTHORIZE, (route) => {
    if (outcomes.slack === "connected") {
      state.sources = [...state.sources, SLACK_SOURCE];
    }
    return route.fulfill({
      status: 303,
      headers: {
        location: back(
          page,
          `/sources?slack=${outcomes.slack}&source=${SLACK_SOURCE.id}`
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
        ? `/sources?github=connected&source=${githubSourceId(LIVE_GITHUB.installationId)}`
        : `/sources?github=${outcomes.github}`;
    return route.fulfill({
      status: 303,
      headers: { location: back(page, path) },
    });
  });
  await page.route(LINEAR_CONNECT, (route) => {
    if (outcomes.linear === "connected") {
      state.linear = [LINEAR_SOURCE];
    }
    return route.fulfill({
      status: 303,
      headers: {
        location: back(
          page,
          `/sources?linear=${outcomes.linear}&source=${LINEAR_SOURCE.id}`
        ),
      },
    });
  });
  await page.route(`${API}/targets.list`, async (route) => {
    const { sourceId } = route.request().postDataJSON();
    const provider = providerOf(sourceId);
    if (provider === "slack") {
      if (options.channelDelayMs !== undefined) {
        await new Promise((resolve) =>
          setTimeout(resolve, options.channelDelayMs)
        );
      }
      if (state.channelFailures > 0) {
        state.channelFailures -= 1;
        return route.fulfill({ status: 500, json: {} });
      }
    }
    const items = {
      slack: options.channels ?? CHANNELS,
      github: REPOS,
      linear: options.teams ?? TEAMS,
    }[provider];
    return route.fulfill({ json: targetPage(items) });
  });
  await page.route(`${API}/targets.set`, (route) => {
    if (state.saveFailures > 0) {
      state.saveFailures -= 1;
      return route.fulfill({ status: 500, json: {} });
    }
    const body = route.request().postDataJSON();
    state.saved.push({ kind: providerOf(body.sourceId), body });
    return route.fulfill({ json: body });
  });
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
