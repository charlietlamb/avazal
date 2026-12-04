import type { Browser, Page } from "@playwright/test";
import { expectHydrated } from "../hydration";
import { demoUrls } from "./demo-stack";
import { installOverlay } from "./overlay";
import { useMacSystemFont } from "./system-font";

export interface Look {
  readonly captions: boolean;
  readonly dark: boolean;
  readonly scale: number;
}

export const VIEWPORT = { width: 1920, height: 1080 };

const SIGN_IN_TIMEOUT_MS = 120_000;

const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

const signIn = async (page: Page) => {
  await page.goto("/w");
  const useTestOrg = page.getByRole("button", { name: "Use test org" });
  await expectHydrated(useTestOrg, SIGN_IN_TIMEOUT_MS);
  await useTestOrg.click();
  await page
    .locator("[data-design=row]")
    .first()
    .waitFor({ timeout: SIGN_IN_TIMEOUT_MS });
};

export const openSession = async (browser: Browser, look: Look) => {
  const theme = look.dark ? "dark" : "light";
  const context = await browser.newContext({
    baseURL: demoUrls.web,
    viewport: VIEWPORT,
    deviceScaleFactor: look.scale,
    colorScheme: theme,
    reducedMotion: "no-preference",
    userAgent: MAC_CHROME,
  });
  await context.addInitScript((value) => {
    localStorage.setItem("theme", value);
  }, theme);
  await useMacSystemFont(context);
  const page = await context.newPage();
  await installOverlay(page, look.captions);
  await signIn(page);
  return page;
};
