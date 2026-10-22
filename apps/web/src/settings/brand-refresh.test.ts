import { describe, expect, test } from "bun:test";
import { MailRequestError } from "@/mail/mail-api";
import { brandDomain, brandRefreshError } from "@/settings/brand-refresh";

const failure = (tag: string) =>
  new MailRequestError("/v1/org/brand/refresh", 404, { _tag: tag });

describe("brandDomain", () => {
  test("prefers the domain the workspace already opened", () => {
    expect(
      brandDomain({ autoJoinDomain: "acme.com", eligibleDomain: "other.com" })
    ).toBe("acme.com");
  });

  test("falls back to the member's work domain", () => {
    expect(
      brandDomain({ autoJoinDomain: null, eligibleDomain: "acme.com" })
    ).toBe("acme.com");
  });
});

describe("brandRefreshError", () => {
  test("names the domain when it has no logo", () => {
    expect(brandRefreshError(failure("BrandNotFound"), "acme.com")).toBe(
      "No logo found on acme.com."
    );
  });

  test("explains personal email domains", () => {
    expect(brandRefreshError(failure("DomainIneligible"), null)).toBe(
      "Your email is with a personal provider, so there's no company logo to find."
    );
  });

  test("anything else asks to retry", () => {
    expect(brandRefreshError(new Error("offline"), "acme.com")).toBe(
      "Couldn't refetch the logo. Try again."
    );
  });
});
