import { chromium, type FullConfig } from "@playwright/test";
import { AUTH_STATE } from "./auth-state";
import { signInWithTestOrg } from "./support";

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? "";
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL });
  await signInWithTestOrg(page);
  await page.context().storageState({ path: AUTH_STATE });
  await browser.close();
}
