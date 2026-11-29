import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import { makeRng, type Rng } from "../fuzz/rng";

const SEEDS = (process.env.COMPOSER_FUZZ_SEEDS ?? "11,12")
  .split(",")
  .map(Number);
const STEPS = Number(process.env.COMPOSER_FUZZ_STEPS ?? "60");
const CHANNELS = ["general", "design", "customers"] as const;
const WORDS = [
  "ship",
  "pricing",
  "export",
  "harbor",
  "rollout",
  "review",
  "notes",
  "café",
  "日本語",
  "👍",
];
const WORD = /[\p{L}\p{N}]{3,}/gu;
const INVISIBLE = /[\u200b\u00a0]/g;
const SPACES = /\s+/g;
const SENT_WAIT_MS = 10_000;
const RELOAD_WAIT_MS = 30_000;
const PEOPLE = ["Maya", "Sarah", "Tom", "Charlie", "Noor"];

type Channel = (typeof CHANNELS)[number];

interface Run {
  channel: Channel;
  readonly errors: string[];
  readonly log: string[];
  readonly page: Page;
  readonly rng: Rng;
  readonly seed: number;
  serial: number;
}

const input = (run: Run) => composer(run.page, `Message #${run.channel}`);

const draftText = (box: Locator) =>
  box.evaluate((element) => (element as HTMLElement).innerText);

const normalize = (text: string) =>
  text.replace(INVISIBLE, " ").replace(SPACES, " ").trim();

const words = (text: string) => normalize(text).match(WORD) ?? [];

const phrase = (rng: Rng) =>
  Array.from({ length: rng.int(1, 4) }, () => rng.pick(WORDS)).join(" ");

const paste = (box: Locator, text: string) =>
  box.evaluate((element, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData,
      })
    );
  }, text);

const closeSuggestions = async (page: Page) => {
  if (await page.locator("#composer-suggestions").isVisible()) {
    await page.keyboard.press("Escape");
  }
};

const openChannel = async (run: Run, channel: Channel) => {
  run.channel = channel;
  await sidebarLink(run.page, channel).click();
  await expect(input(run)).toBeVisible();
  await input(run).click();
  await run.page.keyboard.press("ControlOrMeta+End");
};

type Action = (run: Run) => Promise<string>;

const send: Action = async (run) => {
  await closeSuggestions(run.page);
  run.serial += 1;
  const token = `cz${run.seed}x${run.serial}q`;
  const box = input(run);
  await run.page.keyboard.press("ControlOrMeta+End");
  await run.page.keyboard.type(` ${token}`);
  const expected = words(await draftText(box));
  await run.page.keyboard.press("Enter");
  const sent = run.page.getByRole("article").filter({ hasText: token });
  await expect(sent, `${token} sent once`).toHaveCount(1, {
    timeout: SENT_WAIT_MS,
  });
  await expect(box).toHaveText("");
  await expect
    .poll(
      async () => {
        const shown = normalize(await sent.innerText());
        return expected.filter((word) => !shown.includes(word));
      },
      { message: `${token} lost typed words` }
    )
    .toEqual([]);
  await run.page.waitForTimeout(300);
  await expect(sent, `${token} not sent twice`).toHaveCount(1);
  return token;
};

const ACTIONS: readonly (readonly [string, Action, number])[] = [
  [
    "type",
    async (run) => {
      const text = ` ${phrase(run.rng)}`;
      await run.page.keyboard.type(text, { delay: 5 });
      return text;
    },
    8,
  ],
  [
    "paste",
    async (run) => {
      const lines = Array.from({ length: run.rng.int(1, 6) }, () =>
        run.rng.chance(0.3)
          ? `${phrase(run.rng)} @${run.rng.pick(PEOPLE)}`
          : phrase(run.rng)
      );
      const text = ` ${lines.join(run.rng.chance(0.5) ? "\n" : " ")}`;
      await paste(input(run), text);
      return JSON.stringify(text);
    },
    4,
  ],
  [
    "select",
    async (run) => {
      const count = run.rng.int(1, 8);
      for (let index = 0; index < count; index += 1) {
        await run.page.keyboard.press("Shift+ArrowLeft");
      }
      return String(count);
    },
    3,
  ],
  [
    "delete",
    async (run) => {
      const count = run.rng.int(1, 6);
      for (let index = 0; index < count; index += 1) {
        await run.page.keyboard.press("Backspace");
      }
      return String(count);
    },
    3,
  ],
  [
    "select-all-delete",
    async (run) => {
      await run.page.keyboard.press("ControlOrMeta+a");
      await run.page.keyboard.press("Backspace");
      return "";
    },
    1,
  ],
  [
    "undo",
    async (run) => {
      await run.page.keyboard.press("ControlOrMeta+z");
      return "";
    },
    2,
  ],
  [
    "redo",
    async (run) => {
      await run.page.keyboard.press("ControlOrMeta+Shift+z");
      return "";
    },
    1,
  ],
  [
    "newline",
    async (run) => {
      await closeSuggestions(run.page);
      await run.page.keyboard.press("Shift+Enter");
      return "";
    },
    2,
  ],
  [
    "mention",
    async (run) => {
      await run.page.keyboard.type(
        ` @${run.rng.pick(PEOPLE).slice(0, run.rng.int(1, 3))}`,
        { delay: 10 }
      );
      const options = run.page.locator("#composer-suggestions [role=option]");
      if (run.rng.chance(0.7) && (await options.count()) > 0) {
        await run.page.keyboard.press(run.rng.chance(0.5) ? "Enter" : "Tab");
        return "chose";
      }
      await closeSuggestions(run.page);
      return "dismissed";
    },
    3,
  ],
  [
    "emoji",
    async (run) => {
      await run.page.keyboard.type(" :smil", { delay: 10 });
      const options = run.page.locator("#composer-suggestions [role=option]");
      if ((await options.count()) > 0) {
        await run.page.keyboard.press("Enter");
        return "chose";
      }
      await closeSuggestions(run.page);
      return "none";
    },
    1,
  ],
  [
    "switch",
    async (run) => {
      await closeSuggestions(run.page);
      const before = normalize(await draftText(input(run)));
      const from = run.channel;
      const to = run.rng.pick(CHANNELS.filter((channel) => channel !== from));
      await openChannel(run, to);
      await openChannel(run, from);
      await expect
        .poll(async () => normalize(await draftText(input(run))), {
          message: `draft in #${from} kept across a switch`,
        })
        .toBe(before);
      if (run.rng.chance(0.5)) {
        await openChannel(run, to);
      }
      return `${from}->${to}->${run.channel}`;
    },
    3,
  ],
  [
    "reload",
    async (run) => {
      await closeSuggestions(run.page);
      const before = normalize(await draftText(input(run)));
      await run.page.reload();
      await expect(input(run)).toBeVisible({ timeout: RELOAD_WAIT_MS });
      await expect
        .poll(async () => normalize(await draftText(input(run))), {
          message: `draft in #${run.channel} kept across a reload`,
        })
        .toBe(before);
      await input(run).click();
      await run.page.keyboard.press("ControlOrMeta+End");
      return run.channel;
    },
    1,
  ],
  ["send", send, 4],
];

const watch = (run: Run) => {
  run.page.on("pageerror", (error) =>
    run.errors.push(`pageerror: ${error.message}`)
  );
  run.page.on("console", (entry) => {
    if (
      entry.type() === "error" &&
      !entry.text().startsWith("Failed to load resource")
    ) {
      run.errors.push(`console: ${entry.text()}`);
    }
  });
};

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

for (const seed of SEEDS) {
  test(`composer survives fuzz seed ${seed}`, async ({ page }, info) => {
    test.setTimeout(STEPS * 8000 + 60_000);
    const run: Run = {
      channel: "general",
      errors: [],
      log: [],
      page,
      rng: makeRng(seed),
      seed,
      serial: 0,
    };
    watch(run);
    await openChat(page);
    await openChannel(run, "general");
    try {
      for (let step = 0; step < STEPS; step += 1) {
        const [name, action] = run.rng.weighted(
          ACTIONS.map(
            ([label, act, weight]) => [[label, act] as const, weight] as const
          )
        );
        run.log.push(`${step} ${name} ${await action(run)}`);
        expect(run.errors, "page errors").toEqual([]);
      }
      if (normalize(await draftText(input(run))) !== "") {
        run.log.push(`final send ${await send(run)}`);
      }
    } finally {
      await info.attach(`composer fuzz ${seed}`, {
        body: run.log.join("\n"),
        contentType: "text/plain",
      });
    }
  });
}

test("an edit typed just before a reload is kept, and a sent draft stays gone", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "eng").click();
  const box = composer(page, "Message #eng");
  await box.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("saved words");
  await expect.poll(() => draftText(box)).toBe("saved words");
  await page.waitForTimeout(1500);
  await page.keyboard.type(" then more");
  await page.reload();
  await expect(box).toHaveText("saved words then more", {
    timeout: RELOAD_WAIT_MS,
  });
  await box.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("article").filter({ hasText: "saved words then more" })
  ).toHaveCount(1);
  await expect(box).toHaveText("");
  await page.reload();
  await expect(box).toBeVisible({ timeout: RELOAD_WAIT_MS });
  await page.waitForTimeout(1500);
  await expect(box).toHaveText("");
});
