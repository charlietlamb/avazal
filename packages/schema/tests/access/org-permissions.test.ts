import { expect, test } from "bun:test";
import { parseOrganizationRole } from "../../src/access/org-permissions";

test("the strongest stored role wins and unknown roles read as member", () => {
  expect(parseOrganizationRole("owner")).toBe("owner");
  expect(parseOrganizationRole("member, admin")).toBe("admin");
  expect(parseOrganizationRole("member")).toBe("member");
  expect(parseOrganizationRole("billing")).toBe("member");
});
