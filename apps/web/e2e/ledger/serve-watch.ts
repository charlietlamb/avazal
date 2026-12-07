import type { Page } from "@playwright/test";

const WATCH = "**/api/ledger/v1/events.watch";
const HOLD_MS = 5000;
const STEP_MS = 50;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const serveWatch = (page: Page, latest: () => number) =>
  page.route(WATCH, async (route) => {
    const { afterSeq } = route.request().postDataJSON();
    for (
      let held = 0;
      latest() <= afterSeq && held < HOLD_MS && !page.isClosed();
      held += STEP_MS
    ) {
      await wait(STEP_MS);
    }
    await route.fulfill({ json: { seq: latest() } }).catch(() => undefined);
  });
