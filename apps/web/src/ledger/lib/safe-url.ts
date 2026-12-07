const CONNECT_ORIGINS: ReadonlySet<string> = new Set([
  "https://slack.com",
  "https://github.com",
]);

const GITHUB_ORIGIN = "https://github.com";

const plainUrl = (value: string) => {
  const url = URL.parse(value);
  return url && !url.username && !url.password ? url : null;
};

export const isConnectUrl = (value: string) =>
  value.startsWith("/api/ledger/") ||
  CONNECT_ORIGINS.has(plainUrl(value)?.origin ?? "");

export const isGithubUrl = (value: string) =>
  plainUrl(value)?.origin === GITHUB_ORIGIN;
