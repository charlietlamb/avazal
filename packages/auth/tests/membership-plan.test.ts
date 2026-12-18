import { describe, expect, test } from "bun:test";
import {
  autoJoinLookupDomain,
  planMembership,
  workspaceName,
} from "../src/membership/membership-plan";

const none = {
  domainOrganizationId: undefined,
  teamOrganizationId: undefined,
};

describe("planMembership", () => {
  test("joins the domain org when the user has none", () => {
    expect(planMembership({ ...none, domainOrganizationId: "org_b" })).toEqual({
      _tag: "Join",
      organizationId: "org_b",
    });
  });

  test("SP-10 the Slack team's org comes before the domain org", () => {
    expect(
      planMembership({
        domainOrganizationId: "org_domain",
        teamOrganizationId: "org_team",
      })
    ).toEqual({ _tag: "Join", organizationId: "org_team" });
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
});
