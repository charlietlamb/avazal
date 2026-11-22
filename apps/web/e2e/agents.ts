import { expect, type Page } from "@playwright/test";

export const removeAllKeys = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/v1/agents/credentials", {
      credentials: "include",
    });
    const keys = (await response.json()) as { id: string; mine: boolean }[];
    for (const key of keys.filter(({ mine }) => mine)) {
      await fetch(`/v1/agents/credentials/${key.id}`, {
        method: "DELETE",
        credentials: "include",
      });
    }
  });

export const connectFakeAgent = async (page: Page) => {
  await page.goto("/agents");
  await removeAllKeys(page);
  await page.goto("/settings/coding-agents");
  await page.getByRole("button", { name: "Connect agent" }).click();
  const connect = page.getByRole("dialog");
  await connect.getByLabel("API key").fill("fake_e2e_key_1234");
  await connect.getByRole("button", { name: "Connect" }).click();
  await expect(connect).toHaveCount(0);
  await page.goto("/agents");
};
