import { expect, test } from "bun:test";
import { canManageOrganization } from "../src/organization";

test("owners and admins manage the organization, members don't", () => {
  expect(canManageOrganization("owner")).toBe(true);
  expect(canManageOrganization("admin")).toBe(true);
  expect(canManageOrganization("member")).toBe(false);
});
