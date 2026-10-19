import { expect, test } from "bun:test";
import {
  canManageOrganization,
  parseOrganizationRole,
} from "../src/organization";

test("the strongest stored role wins and unknown roles read as member", () => {
  expect(parseOrganizationRole("owner")).toBe("owner");
  expect(parseOrganizationRole("member, admin")).toBe("admin");
  expect(parseOrganizationRole("member")).toBe("member");
  expect(parseOrganizationRole("billing")).toBe("member");
});

test("owners and admins manage the organization, members don't", () => {
  expect(canManageOrganization("owner")).toBe(true);
  expect(canManageOrganization("admin")).toBe(true);
  expect(canManageOrganization("member")).toBe(false);
});
