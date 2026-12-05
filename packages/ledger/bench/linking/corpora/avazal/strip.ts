import type { SnapshotPullRequest } from "./snapshot-schema";

const MIN_TITLE = 10;
const MIN_BRANCH = 10;
const SHORT_SHA = 7;
const REPO_URL = "github\\.com/charlietlamb/avazal";

const escapePattern = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

export const strippableBranch = (ref: string) =>
  ref.includes("/") || ref.length >= MIN_BRANCH;
export const strippableTitle = (title: string) => title.length >= MIN_TITLE;

export type StripTarget = Pick<
  SnapshotPullRequest,
  "headRef" | "number" | "title"
> & { readonly commits: readonly { readonly sha: string }[] };

const rules = ({
  commits,
  headRef,
  number,
  title,
}: StripTarget): readonly RegExp[] => [
  ...(strippableTitle(title) ? [new RegExp(escapePattern(title), "gu")] : []),
  new RegExp(
    `\\[[^\\]]*\\]\\([^)]*${REPO_URL}/(?:pull|issues)/${number}(?!\\d)[^)]*\\)`,
    "gu"
  ),
  new RegExp(
    `https?://${REPO_URL}/(?:pull|issues)/${number}(?!\\d)[^\\s)>\\]]*`,
    "gu"
  ),
  new RegExp(`\\b(?:PRs?|pull request|pull)\\s*#?${number}(?!\\d)`, "giu"),
  new RegExp(`#${number}(?![\\dA-Za-z])`, "gu"),
  ...(strippableBranch(headRef)
    ? [new RegExp(`\`?${escapePattern(headRef)}\`?`, "gu")]
    : []),
  ...commits.map(
    ({ sha }) =>
      new RegExp(
        `\\b${escapePattern(sha.slice(0, SHORT_SHA))}[0-9a-f]{0,${40 - SHORT_SHA}}\\b`,
        "gu"
      )
  ),
];

export const stripReferences = (
  text: string,
  targets: readonly StripTarget[]
) =>
  targets.reduce(
    (current, target) =>
      rules(target).reduce(
        (value, rule) => value.replace(rule, "the earlier PR"),
        current
      ),
    text
  );
