import { expect, test } from "bun:test";
import {
  OrganizationRole,
  type OrgPermission,
  parseOrganizationRole,
  permits,
  roles,
  statements,
} from "../../src/access/org-permissions";

test("the strongest stored role wins and unknown roles read as member", () => {
  expect(parseOrganizationRole("owner")).toBe("owner");
  expect(parseOrganizationRole("member, admin")).toBe("admin");
  expect(parseOrganizationRole("member")).toBe("member");
  expect(parseOrganizationRole("billing")).toBe("member");
});

const grantedBy = (role: OrganizationRole) =>
  Object.entries(statements).flatMap(([resource, actions]) =>
    actions
      .filter((action) => permits(role, { [resource]: [action] }))
      .map((action) => `${resource}:${action}`)
  );

test("each role grants exactly its row of the permission table", () => {
  expect(
    Object.fromEntries(
      OrganizationRole.literals.map((role) => [role, grantedBy(role)])
    )
  ).toEqual({
    owner: [
      "organization:update",
      "organization:delete",
      "member:create",
      "member:update",
      "member:delete",
      "invitation:create",
      "invitation:cancel",
      "team:create",
      "team:update",
      "team:delete",
      "ac:create",
      "ac:read",
      "ac:update",
      "ac:delete",
      "billing:read",
      "billing:manage",
      "sendingDomain:manage",
      "connection:connect",
      "connection:disconnect",
      "share:shareOrgWide",
      "share:revokeAny",
      "agent:manage",
      "audit:read",
      "chatImport:manage",
    ],
    admin: [
      "organization:update",
      "member:create",
      "member:update",
      "member:delete",
      "invitation:create",
      "invitation:cancel",
      "team:create",
      "team:update",
      "team:delete",
      "ac:create",
      "ac:read",
      "ac:update",
      "ac:delete",
      "billing:read",
      "sendingDomain:manage",
      "connection:connect",
      "connection:disconnect",
      "share:shareOrgWide",
      "share:revokeAny",
      "agent:manage",
      "audit:read",
      "chatImport:manage",
    ],
    member: ["ac:read", "share:shareOrgWide"],
  });
});

const everythingOf = (role: OrganizationRole): OrgPermission =>
  Object.fromEntries(
    Object.entries(roles[role].statements).filter(
      ([, actions]) => actions.length > 0
    )
  );

test("each role authorizes everything the role below it can do", () => {
  expect(permits("owner", everythingOf("admin"))).toBe(true);
  expect(permits("admin", everythingOf("member"))).toBe(true);
  expect(permits("admin", everythingOf("owner"))).toBe(false);
  expect(permits("member", everythingOf("admin"))).toBe(false);
});

test("an empty request is never permitted", () => {
  expect(permits("owner", {})).toBe(false);
});
