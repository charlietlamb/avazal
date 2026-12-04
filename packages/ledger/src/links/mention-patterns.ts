export interface Pattern {
  readonly kind: "url" | "key" | "repo-number" | "pr-number";
  readonly regex: RegExp;
  readonly target: (match: RegExpExecArray) => string | number | undefined;
}

export const mentionPatterns: readonly Pattern[] = [
  {
    kind: "url",
    regex:
      /https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(pull|issues)\/(\d+)/giu,
    target: ([, owner, repo, kind, number]) =>
      `github:${owner}/${repo}/${kind === "issues" ? "issues" : "pull"}/${number}`,
  },
  {
    kind: "url",
    regex:
      /https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/commit\/([0-9a-f]{7,40})/giu,
    target: ([, owner, repo, sha]) => `github:${owner}/${repo}/commit/${sha}`,
  },
  {
    kind: "url",
    regex: /https?:\/\/linear\.app\/[\w-]+\/issue\/([a-z][a-z0-9]*-\d+)/giu,
    target: ([, key]) => key && `linear:${key.toUpperCase()}`,
  },
  {
    kind: "repo-number",
    regex: /(?<![\w/])([\w.-]+)\/([\w.-]+)#(\d+)\b/gu,
    target: ([, owner, repo, number]) =>
      `github:${owner}/${repo}/pull/${number}`,
  },
  {
    kind: "key",
    regex: /(?<![\w/.-])([A-Z][A-Z0-9]{1,9}-\d{1,7})(?![\w-])/gu,
    target: ([, key]) => key && `linear:${key}`,
  },
  {
    kind: "pr-number",
    regex: /\b(?:PR|pull request|pull|pr)\s*[#:]?\s*(\d{2,7})\b/giu,
    target: ([, number]) => Number(number),
  },
  {
    kind: "pr-number",
    regex: /(?<![\w/&])#(\d{2,7})\b/gu,
    target: ([, number]) => Number(number),
  },
];

export const closingCue =
  /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b[\s:]*(?:\S+\s+){0,1}$/iu;
export const magicCue =
  /\b(?:refs?|references?|part of|related to|contributes to|towards)\b[\s:]*$/iu;
export const hedgeCue =
  /\b(?:unrelated|not related|probably not|ignore (?:me|this|that)|separate|different (?:issue|rollout|thing|bug)|not sure (?:if|whether)|by mistake|wrong (?:link|ticket|pr|issue)|tangential|aside)\b/iu;

export const branchKey = /(?:^|[/_-])([a-z][a-z0-9]{1,9}-\d{1,7})(?=$|[/_-])/iu;
