import { expect, type Page } from "@playwright/test";
import { gmailControl } from "./support";

const GOOGLE_CONSENT = "https://accounts.google.com/o/oauth2/v2/auth?*";

export const useFakeGoogleSignIn = async (page: Page, email: string) => {
  await gmailControl("/sign-in-as", { email });
  await page.route(GOOGLE_CONSENT, async (route) => {
    const consent = new URL(route.request().url());
    expect((consent.searchParams.get("scope") ?? "").split(" ").sort()).toEqual(
      ["email", "openid", "profile"]
    );
    expect(consent.searchParams.get("include_granted_scopes")).toBe("false");
    const fake = new URL(process.env.GMAIL_AUTHORIZATION_URL ?? "");
    expect(fake.hostname).toBe("127.0.0.1");
    fake.search = consent.search;
    const response = await page.request.get(fake.href, { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    const location = response.headers().location;
    expect(new URL(location).origin).toBe(new URL(page.url()).origin);
    await route.fulfill({ status: 302, headers: { location } });
  });
};
