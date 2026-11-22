import { writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { sidebarLink } from "../../../web/e2e/chat";
import { PROFILE, REPLIES } from "../../../web/e2e/experience-contracts";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const SIZE = { width: 1440, height: 900 };

let desktop: Desktop;

const textStyles = (page: Page) =>
  page.evaluate(() => {
    const roles = new Map<string, { count: number; sample: string }>();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim() ?? "";
      const element = node.parentElement;
      if (text === "" || element === null) {
        continue;
      }
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.bottom < 0 || box.top > innerHeight) {
        continue;
      }
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.opacity === "0") {
        continue;
      }
      const key = [
        style.fontFamily.split(",")[0],
        style.fontSize,
        style.fontWeight,
        style.lineHeight,
        style.letterSpacing,
        style.color,
        style.getPropertyValue("-webkit-font-smoothing"),
        style.fontFeatureSettings,
        style.fontVariantNumeric,
      ].join(" | ");
      const entry = roles.get(key) ?? { count: 0, sample: text.slice(0, 40) };
      entry.count += 1;
      roles.set(key, entry);
    }
    return [...roles.entries()]
      .map(([key, entry]) => ({ key, ...entry }))
      .sort((a, b) => b.count - a.count);
  });

const capture = async (
  name: string,
  prepare: (page: Page) => Promise<void>
) => {
  const { window } = desktop;
  for (const theme of ["dark", "light"] as const) {
    await window.emulateMedia({ colorScheme: theme });
    try {
      await prepare(window);
      await window.waitForTimeout(600);
      await window.screenshot({
        path: test.info().outputPath(`${name}-${theme}.png`),
      });
      writeFileSync(
        test.info().outputPath(`${name}-${theme}.json`),
        JSON.stringify(await textStyles(window), null, 2)
      );
    } catch (error) {
      writeFileSync(
        test.info().outputPath(`${name}-${theme}.error.txt`),
        String(error)
      );
    }
  }
};

test.beforeAll(async ({ browser }) => {
  desktop = await launchDesktop();
  await desktop.app.evaluate(({ BrowserWindow }, size) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
  }, SIZE);
  await signInDesktop(desktop, browser);
  const cdp = await desktop.window.context().newCDPSession(desktop.window);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    ...SIZE,
    deviceScaleFactor: 2,
    mobile: false,
  });
  writeFileSync(
    test.info().outputPath("environment.json"),
    JSON.stringify(
      await desktop.window.evaluate(() => ({
        dpr: devicePixelRatio,
        userAgent: navigator.userAgent,
        root: getComputedStyle(document.documentElement).fontFamily,
        smoothing: getComputedStyle(document.body).getPropertyValue(
          "-webkit-font-smoothing"
        ),
      })),
      null,
      2
    )
  );
});

test.afterAll(async () => {
  await desktop.app.close();
});

const openChannel = async (page: Page, name: string) => {
  await page.goto("app://avazal/chat");
  await sidebarLink(page, name).click();
  await expect(page.locator("[data-message]").first()).toBeVisible();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
};

test("premium audit captures @macos", async () => {
  test.setTimeout(600_000);
  await capture("01-chat-general", (page) => openChannel(page, "general"));
  await capture("02-chat-design", (page) => openChannel(page, "design"));
  await capture("03-chat-thread-pane", async (page) => {
    await openChannel(page, "design");
    await page.getByRole("link").filter({ hasText: REPLIES }).first().click();
    await page.waitForTimeout(800);
  });
  await capture("04-chat-profile-pane", async (page) => {
    await openChannel(page, "design");
    await page.getByRole("link", { name: PROFILE }).first().click();
    await page.waitForTimeout(800);
  });
  await capture("05-chat-message-hover", async (page) => {
    await openChannel(page, "design");
    await page.locator("[data-message]").nth(1).hover();
  });
  await capture("06-cmdk", async (page) => {
    await openChannel(page, "general");
    await page.keyboard.press("Meta+k");
    await page.waitForTimeout(400);
  });
  await capture("07-mail-inbox", async (page) => {
    await page.keyboard.press("Escape");
    await page.goto("app://avazal/");
    await page.waitForTimeout(2500);
  });
  await capture("08-mail-thread", async (page) => {
    await page.goto("app://avazal/");
    await page.waitForTimeout(2000);
    await page
      .locator("[data-thread-row], [role=row], a[href*='thread=']")
      .first()
      .click();
    await page.waitForTimeout(2000);
  });
  await capture("09-calendar", async (page) => {
    await page.goto("app://avazal/calendar");
    await page.waitForTimeout(2500);
  });
  await capture("10-settings", async (page) => {
    await page.goto("app://avazal/settings");
    await page.waitForTimeout(2000);
  });
  await capture("11-settings-mailboxes", async (page) => {
    await page.goto("app://avazal/settings/mailboxes");
    await page.waitForTimeout(2000);
  });
  await capture("12-chat-home", async (page) => {
    await page.goto("app://avazal/chat");
    await page.waitForTimeout(2000);
  });
});
