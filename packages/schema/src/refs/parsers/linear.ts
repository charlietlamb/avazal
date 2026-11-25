import type { ObjectRef } from "../object-ref";
import { httpsUrl } from "./url";

const ISSUE = /^\/([\w-]+)\/issue\/([a-z][a-z0-9]{0,9}-[1-9]\d{0,8})(?:\/|$)/i;

export const linearIssueUrl = (workspace: string, identifier: string) =>
  `https://linear.app/${workspace}/issue/${identifier}`;

export const parseLinear = (raw: string): ObjectRef | null => {
  const url = httpsUrl(raw);
  const [, workspace, identifier] =
    url?.hostname === "linear.app" ? (ISSUE.exec(url.pathname) ?? []) : [];
  return workspace && identifier
    ? { _tag: "LinearIssue", workspace, identifier: identifier.toUpperCase() }
    : null;
};
