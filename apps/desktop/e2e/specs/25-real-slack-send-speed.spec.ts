import { writeFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
} from "../real-slack/connect-workspace";
import {
  openParityInAvazal,
  openParityInSlack,
  PARITY_CHANNEL_ID,
} from "../real-slack/parity-channel";
import {
  largeImage,
  pdfDocument,
  type SendFixture,
  smallImage,
} from "../real-slack/send-fixtures";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  type SlackState,
} from "../real-slack/slack-state";

const RUN = `speed-${Date.now().toString(36)}`;
const RUNS = Number(process.env.SEND_SPEED_RUNS ?? "3");
const SETTLE_MS = 1500;
const SEND_TIMEOUT_MS = 30_000;

type App = "avazal" | "slack";

interface Scenario {
  readonly file: (() => SendFixture) | null;
  readonly images: number;
  readonly name: string;
}

const SCENARIOS: readonly Scenario[] = [
  { name: "text", file: null, images: 0 },
  { name: "small image", file: smallImage, images: 1 },
  { name: "large image", file: largeImage, images: 1 },
  { name: "pdf", file: pdfDocument, images: 0 },
];

interface Sample {
  readonly app: App;
  readonly confirmedMs: number | null;
  readonly fadedMs: number | null;
  readonly heights: readonly number[];
  readonly mediaMs: number | null;
  readonly paintMs: number | null;
  readonly scenario: string;
  readonly shift: number;
  readonly shiftSources: readonly string[];
  readonly uploadMs: number | null;
}

interface Watch {
  readonly confirmedMs: number | null;
  readonly fadedMs: number | null;
  readonly heights: readonly number[];
  readonly mediaMs: number | null;
  readonly paintMs: number | null;
  readonly shift: number;
  readonly shiftSources: readonly string[];
}

const parityCall = async (
  state: SlackState,
  method: string,
  params: Record<string, string>
) =>
  (await (
    await fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: {
        cookie: state.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
        "user-agent": state.userAgent,
      },
      body: new URLSearchParams({ token: state.token ?? "", ...params }),
    })
  ).json()) as Record<string, unknown>;

const watch = (page: Page, app: App, text: string, images: number) =>
  page.evaluate(
    ({ app, text, images }) => {
      const scope = window as unknown as { __send?: unknown };
      const started = performance.now();
      const result = {
        paintMs: null as number | null,
        mediaMs: null as number | null,
        confirmedMs: null as number | null,
        fadedMs: null as number | null,
        shift: 0,
        shiftSources: [] as string[],
        heights: [] as number[],
      };
      const row = () => {
        const selector =
          app === "avazal" ? "article" : "[data-qa=message_container]";
        return [...document.querySelectorAll<HTMLElement>(selector)].find(
          (element) => element.textContent?.includes(text)
        );
      };
      const confirmed = (element: HTMLElement) =>
        app === "avazal"
          ? element.closest("[data-outbox]") === null &&
            element.querySelector("[data-outbox]") === null &&
            (element.closest("[data-message]") !== null ||
              element.querySelector("[data-message]") !== null)
          : !(
              element
                .closest("[data-item-key]")
                ?.getAttribute("data-item-key") ?? "xxxxx"
            ).includes("xxxxx");
      const faded = (element: HTMLElement) =>
        [element, ...element.querySelectorAll("*")].some(
          (node) => Number(getComputedStyle(node).opacity) < 0.99
        );
      const loaded = (element: HTMLElement) =>
        [...element.querySelectorAll("img")].filter(
          (image) =>
            image.complete &&
            image.naturalWidth > 0 &&
            image.getBoundingClientRect().width > 64
        ).length;
      const check = () => {
        const element = row();
        if (element === undefined) {
          return;
        }
        const at = performance.now() - started;
        result.paintMs ??= at;
        const height = Math.round(element.getBoundingClientRect().height);
        if (result.heights.at(-1) !== height) {
          result.heights.push(height);
        }
        if (result.mediaMs === null && loaded(element) >= images) {
          result.mediaMs = at;
        }
        if (result.confirmedMs === null && confirmed(element)) {
          result.confirmedMs = at;
        }
        if (
          result.confirmedMs === null &&
          result.fadedMs === null &&
          faded(element)
        ) {
          result.fadedMs = at;
        }
      };
      const mutations = new MutationObserver(check);
      mutations.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
      document.addEventListener("load", check, true);
      const shifts = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
          sources: {
            node: Node | null;
            previousRect: DOMRectReadOnly;
            currentRect: DOMRectReadOnly;
          }[];
        })[]) {
          if (entry.hadRecentInput) {
            continue;
          }
          result.shift += entry.value;
          for (const source of entry.sources) {
            const node = source.node instanceof Element ? source.node : null;
            const rect = (box: DOMRectReadOnly) =>
              [box.x, box.y, box.width, box.height].map(Math.round).join(",");
            result.shiftSources.push(
              `${node?.tagName ?? "?"}.${String(node?.className ?? "").slice(0, 60)} "${(node?.textContent ?? "").slice(0, 30)}" ${rect(source.previousRect)} -> ${rect(source.currentRect)}`
            );
          }
        }
      });
      shifts.observe({ type: "layout-shift" });
      const tick = () => {
        check();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      scope.__send = result;
    },
    { app, text, images }
  );

const watched = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __send: Watch }).__send
  ) as Promise<Watch>;

const finish = async (page: Page, images: number) => {
  await expect
    .poll(
      async () => {
        const state = await watched(page);
        return (
          state.confirmedMs !== null && (images === 0 || state.mediaMs !== null)
        );
      },
      { timeout: SEND_TIMEOUT_MS, intervals: [50] }
    )
    .toBe(true);
  await page.waitForTimeout(SETTLE_MS);
  return watched(page);
};

const avazalSend = async (
  page: Page,
  composer: Locator,
  scenario: Scenario,
  text: string
): Promise<Sample> => {
  let uploadMs: number | null = null;
  if (scenario.file !== null) {
    const started = Date.now();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(scenario.file());
    await page
      .locator("[data-ready]")
      .first()
      .waitFor({ timeout: SEND_TIMEOUT_MS });
    uploadMs = Date.now() - started;
  }
  await composer.click();
  await page.keyboard.insertText(text);
  await page.locator("[data-ready]").first().waitFor();
  await watch(page, "avazal", text, scenario.images);
  await page.keyboard.press("Enter");
  const result = await finish(page, scenario.images);
  return { app: "avazal", scenario: scenario.name, uploadMs, ...result };
};

const slackSend = async (
  page: Page,
  scenario: Scenario,
  text: string
): Promise<Sample> => {
  let uploadMs: number | null = null;
  if (scenario.file !== null) {
    const started = Date.now();
    const completed = page.waitForResponse(
      (response) => response.url().includes("/api/files.completeUpload"),
      { timeout: SEND_TIMEOUT_MS }
    );
    await page
      .locator("input[data-qa=file_upload]")
      .setInputFiles(scenario.file());
    await completed;
    uploadMs = Date.now() - started;
  }
  await page
    .locator("[data-qa=message_input] [contenteditable]")
    .first()
    .click();
  await page.keyboard.insertText(text);
  await watch(page, "slack", text, scenario.images);
  await page.keyboard.press("Enter");
  const result = await finish(page, scenario.images);
  return { app: "slack", scenario: scenario.name, uploadMs, ...result };
};

const median = (values: readonly (number | null)[]) => {
  const known = values
    .filter((value): value is number => value !== null)
    .toSorted((a, b) => a - b);
  return known.length === 0
    ? null
    : Math.round(known[Math.floor(known.length / 2)] ?? 0);
};

const report = (samples: readonly Sample[]) =>
  SCENARIOS.flatMap((scenario) =>
    (["avazal", "slack"] as const).map((app) => {
      const runs = samples.filter(
        (sample) => sample.app === app && sample.scenario === scenario.name
      );
      return {
        scenario: scenario.name,
        app,
        upload: median(runs.map((run) => run.uploadMs)),
        paint: median(runs.map((run) => run.paintMs)),
        media: median(runs.map((run) => run.mediaMs)),
        confirmed: median(runs.map((run) => run.confirmedMs)),
        faded: runs.filter((run) => run.fadedMs !== null).length,
        shift: Math.max(...runs.map((run) => run.shift)),
        heights: runs.map((run) => run.heights.join("→")).join(" | "),
      };
    })
  );

const cleanUp = async (state: SlackState) => {
  const history = (await parityCall(state, "conversations.history", {
    channel: PARITY_CHANNEL_ID,
    limit: "200",
  })) as {
    messages?: {
      ts: string;
      text?: string;
      files?: { id: string }[];
    }[];
  };
  for (const message of history.messages ?? []) {
    if (!message.text?.includes(RUN)) {
      continue;
    }
    for (const file of message.files ?? []) {
      await parityCall(state, "files.delete", { file: file.id });
    }
    await parityCall(state, "chat.delete", {
      channel: PARITY_CHANNEL_ID,
      ts: message.ts,
    });
  }
};

test("@real-slack sends as fast as Slack web, text and attachments", async ({
  browser,
}) => {
  test.skip(
    process.env.E2E_SEND_SPEED !== "1",
    "set E2E_SEND_SPEED=1 to benchmark sends against Slack web"
  );
  test.setTimeout(1_800_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const desktop = await launchDesktop();
  const samples: Sample[] = [];
  let slack: Awaited<ReturnType<typeof openParityInSlack>> | undefined;
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const { window } = desktop;
    const workspaceId = await connectSlack(desktop, browser, parity);
    await importEveryChannel(desktop, workspaceId);
    const composer = await openParityInAvazal(window, workspaceId);
    slack = await openParityInSlack(browser, parity);
    const web = slack.page;

    for (let attempt = 0; attempt < RUNS; attempt++) {
      for (const scenario of SCENARIOS) {
        const label = `${RUN} ${scenario.name} ${attempt}`;
        samples.push(
          await avazalSend(window, composer, scenario, `${label} avazal`)
        );
        samples.push(await slackSend(web, scenario, `${label} slack`));
      }
    }
    const table = report(samples);
    console.table(table);
    const out = test.info().outputPath("send-speed.json");
    writeFileSync(out, JSON.stringify({ table, samples }, null, 2));
    if (process.env.SEND_SPEED_OUT) {
      writeFileSync(
        process.env.SEND_SPEED_OUT,
        JSON.stringify({ table, samples }, null, 2)
      );
    }
  } finally {
    await cleanUp(parity).catch(() => undefined);
    await slack?.context.close();
    await desktop.app.close();
  }
});
