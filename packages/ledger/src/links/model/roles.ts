import type { LinkModel } from "./link-model";
import { escapeRegex, memoOn } from "./memo";
import type { Author, Role } from "./rows";

export const ALTERNATIVE = "|";

const matcherOf = memoOn(
  (role: Role) =>
    new RegExp(
      `^(?:${role.subject
        .split(ALTERNATIVE)
        .map((glob) => escapeRegex(glob.trim()).replaceAll("\\*", ".+"))
        .join("|")})$`,
      "u"
    )
);

export const roleOf = (model: LinkModel, subject: string) =>
  model.roles.find((role) => matcherOf(role).test(subject));

export const inRoles = (
  names: readonly string[] | undefined,
  role: Role | undefined
) =>
  names === undefined ||
  names.includes("any") ||
  (role !== undefined &&
    (names.includes(role.name) || (role.anchor && names.includes("anchor"))));

export const subjectPatterns = (model: LinkModel, names: readonly string[]) =>
  model.roles
    .filter((role) => inRoles(names, role))
    .flatMap((role) =>
      role.subject.split(ALTERNATIVE).map((glob) =>
        glob
          .trim()
          .replaceAll(/[\\%_]/gu, "\\$&")
          .replaceAll("*", "%")
      )
    );

const covers = (field: string, path: string) =>
  path === field || path.startsWith(`${field}.`);

export const authorOf = (
  role: Role | undefined,
  path: string,
  byAgent: boolean
): Author => {
  const field = role?.fields
    .filter((row) => covers(row.path, path))
    .toSorted((left, right) => right.path.length - left.path.length)[0];
  if (field?.author === "owner" || field?.author === "agent") {
    return field.author;
  }
  return byAgent ? "agent" : "human";
};
