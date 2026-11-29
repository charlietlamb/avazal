import type { Locator, Page } from "@playwright/test";

const DIRECTORY_MEMBERS = /\/members$/;

declare global {
  interface Window {
    __keyLatency: number[];
  }
}

export const LARGE_WORKSPACE = 10_000;

const fakeName = (index: number) => `Person${index} Tester${index % 97}`;

export const growDirectory = (page: Page, extra: number) =>
  page.route(
    (url) =>
      DIRECTORY_MEMBERS.test(url.pathname) && url.searchParams.has("limit"),
    async (route) => {
      const response = await route.fetch();
      const members = (await response.json()) as Record<string, unknown>[];
      const [template] = members;
      const grown =
        template === undefined
          ? members
          : [
              ...members,
              ...Array.from({ length: extra }, (_, index) => ({
                ...template,
                externalId: `UFAKE${index}`,
                name: fakeName(index),
                displayName: `person${index}`,
                realName: fakeName(index),
                email: `person${index}@example.com`,
                deleted: false,
                isBot: false,
              })),
            ];
      await route.fulfill({ response, json: grown });
    }
  );

export const watchKeys = (page: Page) =>
  page.addInitScript(() => {
    window.__keyLatency = [];
    window.addEventListener(
      "keydown",
      (event) => {
        const start = event.timeStamp;
        requestAnimationFrame(() =>
          setTimeout(() => window.__keyLatency.push(performance.now() - start))
        );
      },
      true
    );
  });

export interface Summary {
  readonly max: number;
  readonly p50: number;
  readonly p95: number;
}

const percentile = (sorted: readonly number[], at: number) =>
  Math.round(
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * at))] ?? 0
  );

const summarize = (values: readonly number[]): Summary => {
  const sorted = values.toSorted((a, b) => a - b);
  return {
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    max: Math.round(sorted.at(-1) ?? 0),
  };
};

export const pressTimed = async (page: Page, keys: readonly string[]) => {
  await page.evaluate(() => {
    window.__keyLatency = [];
  });
  for (const key of keys) {
    await page.keyboard.press(key, { delay: 30 });
  }
  await page.waitForFunction(
    (count) => window.__keyLatency.length >= count,
    keys.length
  );
  return summarize(await page.evaluate(() => window.__keyLatency));
};

export const typeTimed = (page: Page, text: string) =>
  pressTimed(page, [...text]);

export const pasteTimed = (input: Locator, text: string) =>
  input.evaluate(async (element, pasted) => {
    element.focus();
    const selection = document.getSelection();
    selection?.selectAllChildren(element);
    selection?.collapseToEnd();
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    const start = performance.now();
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData,
      })
    );
    const handled = performance.now() - start;
    await new Promise((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve))
    );
    return {
      handled: Math.round(handled),
      painted: Math.round(performance.now() - start),
    };
  }, text);

export const prose = (bytes: number, mentionEvery = 0) => {
  const lines: string[] = [];
  let size = 0;
  for (let index = 0; size < bytes; index += 1) {
    const mention =
      mentionEvery > 0 && index % mentionEvery === 0
        ? ` @person${index % LARGE_WORKSPACE}`
        : "";
    const line = `Line ${index} of the quarterly export notes, with pricing and rollout detail${mention}.`;
    lines.push(line);
    size += line.length + 1;
  }
  return lines.join("\n");
};
