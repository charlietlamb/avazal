import { type Page, test } from "@playwright/test";

const THEMES = ["light", "dark"] as const;
const SHOTS = process.env.MCP_OAUTH_SHOTS;

export const shoot = async (page: Page, name: string) => {
  for (const theme of THEMES) {
    await page.emulateMedia({ colorScheme: theme });
    await page.screenshot({
      path: SHOTS
        ? `${SHOTS}/${name}-${theme}.png`
        : test.info().outputPath(`${name}-${theme}.png`),
    });
  }
};
