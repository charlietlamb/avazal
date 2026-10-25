import { Schema } from "effect";

export const OrganizationRole = Schema.Literal("owner", "admin", "member");
export type OrganizationRole = typeof OrganizationRole.Type;

const ROLE_STRENGTH: readonly OrganizationRole[] = ["owner", "admin", "member"];

export const parseOrganizationRole = (stored: string): OrganizationRole => {
  const roles = stored.split(",").map((role) => role.trim());
  return ROLE_STRENGTH.find((role) => roles.includes(role)) ?? "member";
};
