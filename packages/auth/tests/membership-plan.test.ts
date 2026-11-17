import { describe, expect, test } from "bun:test";
import {
  autoJoinLookupDomain,
  planMembership,
  workspaceName,
  workspaceSlug,
} from "../src/membership/membership-plan";

describe("planMembership", () => {
  test("joins the domain org when the user has none", () => {
    expect(
      planMembership({ domainOrganizationId: "org_b", emailVerified: true })
    ).toEqual({
      _tag: "Join",
      organizationId: "org_b",
    });
  });

  test("creates a workspace otherwise", () => {
    expect(
      planMembership({ domainOrganizationId: undefined, emailVerified: true })
    ).toEqual({
      _tag: "Create",
    });
  });

  test("does not join a matching domain until the email is verified", () => {
    expect(
      planMembership({ domainOrganizationId: "org_b", emailVerified: false })
    ).toEqual({
      _tag: "Create",
    });
  });
});

describe("autoJoinLookupDomain", () => {
  test("only verified work emails look up a domain org", () => {
    expect(
      autoJoinLookupDomain({
        email: "ana@acme.com",
        emailVerified: true,
        name: "Ana",
      })
    ).toBe("acme.com");
    expect(
      autoJoinLookupDomain({
        email: "ana@acme.com",
        emailVerified: false,
        name: "Ana",
      })
    ).toBeNull();
    expect(
      autoJoinLookupDomain({
        email: "ana@gmail.com",
        emailVerified: true,
        name: "Ana",
      })
    ).toBeNull();
  });
});

describe("workspace naming", () => {
  test("names a work-email workspace after the company domain", () => {
    expect(
      workspaceName({ email: "ana@acme.com", emailVerified: true, name: "Ana" })
    ).toBe("Acme");
  });

  test("names a personal-email workspace after the person", () => {
    expect(
      workspaceName({
        email: "ana@gmail.com",
        emailVerified: true,
        name: "Ana Ruiz",
      })
    ).toBe("Ana's workspace");
    expect(
      workspaceName({ email: "ana@gmail.com", emailVerified: true, name: " " })
    ).toBe("My workspace");
  });

  test("slugs are lowercase, dash-separated, and suffixed", () => {
    expect(workspaceSlug("Ana's workspace", "x7k2")).toBe(
      "ana-s-workspace-x7k2"
    );
    expect(workspaceSlug("!!!", "x7k2")).toBe("x7k2");
  });
});
