import type { LinkEvent } from "./link-event";

const ISSUE =
  /^https?:\/\/linear\.app\/([\w-]+)\/issue\/([A-Za-z][A-Za-z0-9]*-\d+)(?:[/?#]|$)/u;

export const linearWorkspaceOf = ({ subject, url }: LinkEvent) => {
  const [, workspace, key] = ISSUE.exec(url ?? "") ?? [];
  return key !== undefined && subject === `linear:${key.toUpperCase()}`
    ? workspace
    : undefined;
};
