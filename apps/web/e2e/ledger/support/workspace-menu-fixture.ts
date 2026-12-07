import { randomBytes } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import { skipOnboarding, stackQuery } from "../../support";

const tag = () => randomBytes(10).toString("hex");
const logo = (color: string, shape: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${color}"/><path d="${shape}" fill="white"/></svg>`
  )}`;

export const CURRENT = {
  name: "Avazal Test",
  logo: logo("#2551db", "M8 29 20 8l12 21Z"),
};
export const ALTERNATIVE = {
  name: "Northstar Studio",
  logo: logo("#973073", "M20 6 34 20 20 34 6 20Z"),
};
export const OUTSIDER = "Independent Studio";

export const activeSession = async (page: Page) => {
  const response = await page.request.get("/api/auth/get-session");
  expect(response.ok()).toBe(true);
  const { session, user } = await response.json();
  return {
    id: session.id,
    organizationId: session.activeOrganizationId,
    userId: user.id,
    name: user.name,
  };
};

export const test = base.extend<{
  readonly signedIn: undefined;
  readonly workspaceIds: {
    readonly alternative: string;
    readonly outsider: string;
  };
}>({
  signedIn: async ({ page }, use) => {
    await skipOnboarding(page);
    const response = await page.request.post("/api/dev/sign-in");
    expect(response.ok(), "test org sign-in failed").toBe(true);
    await use(undefined);
  },
  workspaceIds: async ({ page, signedIn: _signedIn }, use) => {
    const { organizationId, userId } = await activeSession(page);
    const [original] = await stackQuery<{ logo: string | null }>(
      "SELECT logo FROM organization WHERE id = $1",
      [organizationId]
    );
    const alternative = `org_${tag()}`;
    const outsider = `org_${tag()}`;
    await stackQuery(
      `WITH added AS (
         INSERT INTO organization (id, name, slug, logo, created_at)
         VALUES ($1, $2, $1, $3, now()), ($4, $5, $4, null, now())
         RETURNING id
       )
       INSERT INTO member (id, organization_id, user_id, role, created_at)
       SELECT $6, id, $7, 'member', now() FROM added WHERE id = $1`,
      [
        alternative,
        ALTERNATIVE.name,
        ALTERNATIVE.logo,
        outsider,
        OUTSIDER,
        `mem_${tag()}`,
        userId,
      ]
    );
    try {
      await stackQuery("UPDATE organization SET logo = $2 WHERE id = $1", [
        organizationId,
        CURRENT.logo,
      ]);
      await use({ alternative, outsider });
    } finally {
      await stackQuery("UPDATE organization SET logo = $2 WHERE id = $1", [
        organizationId,
        original?.logo ?? null,
      ]);
      await stackQuery("DELETE FROM organization WHERE id IN ($1, $2)", [
        alternative,
        outsider,
      ]);
    }
  },
});
