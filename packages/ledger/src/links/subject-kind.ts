export type SubjectKind =
  | "pr"
  | "ticket"
  | "message"
  | "session"
  | "deploy"
  | "commit"
  | "check"
  | "work"
  | "other";

const shapes: readonly (readonly [SubjectKind, RegExp])[] = [
  ["pr", /^github:[^/]+\/[^/]+\/pull\/\d+$/u],
  ["deploy", /^github:[^/]+\/[^/]+\/deployments\/[^/]+$/u],
  ["commit", /^github:[^/]+\/[^/]+\/commit\/[0-9a-f]{7,40}$/u],
  ["check", /^github:[^/]+\/[^/]+\/checks\/[^/]+$/u],
  ["ticket", /^(?:linear|jira):[A-Z][A-Z0-9]*-\d+$/u],
  ["message", /^slack:/u],
  ["session", /^agent:/u],
  ["work", /^work:/u],
];

export const subjectKind = (subject: string): SubjectKind =>
  shapes.find(([, shape]) => shape.test(subject))?.[0] ?? "other";

export const isAnchor = (kind: SubjectKind) =>
  kind === "pr" || kind === "ticket";

const pullShape = /^github:([^/]+\/[^/]+)\/pull\/(\d+)$/u;

export const pullParts = (subject: string) => {
  const match = pullShape.exec(subject);
  return match?.[1] && match[2]
    ? { repo: match[1], number: Number(match[2]) }
    : undefined;
};
