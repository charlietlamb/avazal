import { attributeOf, type LinkEvent } from "./link-event";

const ISSUE =
  /^https?:\/\/linear\.app\/([\w-]+)\/issue\/([A-Za-z][A-Za-z0-9]*-\d+)(?:[/?#]|$)/u;

const linearWorkspaceOf = ({ subject, url }: LinkEvent) => {
  const [, workspace, key] = ISSUE.exec(url ?? "") ?? [];
  return key !== undefined && subject === `linear:${key.toUpperCase()}`
    ? workspace
    : undefined;
};

export const linearWorkspaceEvidence = (events: readonly LinkEvent[]) => {
  const workspaces = new Set(
    events.flatMap((event) => linearWorkspaceOf(event) ?? [])
  );
  const issueIds = new Set(
    events.flatMap((event) => attributeOf(event, "linearId") ?? [])
  );
  if (workspaces.size > 1 || issueIds.size > 1) {
    return null;
  }
  return [...workspaces][0];
};
