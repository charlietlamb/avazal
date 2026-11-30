import { describe, expect, test } from "bun:test";
import {
  autoJoinLookupDomain,
  planMembership,
  workspaceName,
  workspaceSlug,
} from "../src/membership/membership-plan";

const none = {
  domainOrganizationId: undefined,
  guest: false,
  teamOrganizationId: undefined,
};

describe("planMembership", () => {
  test("joins the domain org when the user has none", () => {
    expect(planMembership({ ...none, domainOrganizationId: "org_b" })).toEqual({
      _tag: "Join",
      organizationId: "org_b",
    });
  });

  test("a guest whose domain org exists still joins it", () => {
    expect(
      planMembership({ ...none, domainOrganizationId: "org_b", guest: true })
    ).toEqual({ _tag: "Join", organizationId: "org_b" });
  });

  test("SP-10 the Slack team's org comes before the domain org", () => {
    expect(
      planMembership({
        domainOrganizationId: "org_domain",
        guest: true,
        teamOrganizationId: "org_team",
      })
    ).toEqual({ _tag: "Join", organizationId: "org_team" });
  });

  test("never creates a workspace for a guest", () => {
    expect(planMembership({ ...none, guest: true })).toEqual({
      _tag: "Guest",
    });
  });

  test("creates a workspace otherwise", () => {
    expect(planMembership(none)).toEqual({ _tag: "Create" });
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
