import { type Browser, expect, type Page, test } from "@playwright/test";
import { stackQuery } from "./support";

export const PASSWORD = "correct-horse-battery-staple";

const baseUrl = () => test.info().project.use.baseURL ?? "";

interface Session {
  readonly session: { readonly activeOrganizationId: string };
  readonly user: { readonly id: string };
}

export const ownerSession = async (page: Page) => {
  const response = await page.request.get(
    "/api/auth/get-session?disableCookieCache=true"
  );
  expect(response.ok()).toBe(true);
  return (await response.json()) as Session;
};

export const addTeammate = async (
  browser: Browser,
  organizationId: string,
  teammate: { readonly email: string; readonly name: string }
) => {
  const context = await browser.newContext({
    baseURL: baseUrl(),
    storageState: { cookies: [], origins: [] },
  });
  const signedUp = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(baseUrl()).origin },
    data: { ...teammate, password: PASSWORD },
  });
  expect(signedUp.status()).toBe(200);
  const { user } = (await signedUp.json()) as { user: { id: string } };
  await context.close();
  await stackQuery(
    "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ($1, $2, $3, 'member', now())",
    [`mbr_${user.id}`, organizationId, user.id]
  );
  return user.id;
};

export const themedShots = async (
  page: Page,
  dir: string | undefined,
  name: string
) => {
  if (dir === undefined) {
    return;
  }
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
  }
};

export const grantsOf = async (page: Page, kind: string, id: string) => {
  const response = await page.request.get(
    `/v1/access/grants?${new URLSearchParams({ kind, id })}`
  );
  expect(response.status()).toBe(200);
  return (await response.json()) as {
    readonly access: { readonly level: string; readonly canShare: boolean };
    readonly grants: readonly {
      readonly level: string;
      readonly to: { readonly _tag: string; readonly userId?: string };
    }[];
  };
};
