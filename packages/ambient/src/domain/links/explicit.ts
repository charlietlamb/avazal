import type { LinkBasis } from "@avazal/schema/ambient/links";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { refKey } from "@avazal/schema/refs/object-ref";
import { parseRef } from "@avazal/schema/refs/parse-ref";

export interface IssueTeams {
  readonly keys: ReadonlySet<string>;
  readonly workspace: string;
}

export interface Reference {
  readonly basis: LinkBasis;
  readonly to: ObjectRef;
}

export interface Mentioned {
  readonly self: ObjectRef;
  readonly teams: IssueTeams | null;
  readonly text: string;
  readonly urls: readonly string[];
}

const ISSUE_KEY = /\b([A-Z][A-Z0-9]{0,9})-([1-9]\d{0,8})\b/g;

const issueKeys = (text: string, teams: IssueTeams | null): Reference[] =>
  teams === null
    ? []
    : [...text.matchAll(ISSUE_KEY)].flatMap(([identifier, team]) =>
        team !== undefined && teams.keys.has(team)
          ? [
              {
                basis: "issue_key" as const,
                to: {
                  _tag: "LinearIssue" as const,
                  workspace: teams.workspace,
                  identifier,
                },
              },
            ]
          : []
      );

const urlRefs = (urls: readonly string[]): Reference[] =>
  urls.flatMap((url) => {
    const to = parseRef(url);
    return to === null ? [] : [{ basis: "url" as const, to }];
  });

export const explicitReferences = (
  mentioned: Mentioned
): readonly Reference[] => {
  const own = refKey(mentioned.self);
  const seen = new Set<string>([own]);
  return [
    ...urlRefs(mentioned.urls),
    ...issueKeys(mentioned.text, mentioned.teams),
  ].filter(({ to }) => {
    const key = refKey(to);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};
