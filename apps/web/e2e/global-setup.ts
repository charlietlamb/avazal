import { chromium, type FullConfig } from "@playwright/test";
import { AUTH_STATE } from "./auth-state";
import { signInWithTestOrg } from "./support";

export default async function globalSetup(config: FullConfig) {
  const use = config.projects[0]?.use;
  const browser = await chromium.launch(use?.launchOptions);
  const page = await browser.newPage({
    baseURL: use?.baseURL ?? "",
    reducedMotion: "reduce",
  });
  await signInWithTestOrg(page);
  await page.context().storageState({ path: AUTH_STATE });
  await browser.close();
}
