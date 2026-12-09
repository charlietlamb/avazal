const SLACK_LINK = /<((?:https?|mailto):[^|>\s]+)(?:\|[^>]*)?>/g;

const HOST_KINDS: readonly (readonly [string, string])[] = [
  ["slack.com", "slack"],
  ["linear.app", "linear"],
  ["github.com", "github"],
  ["avazal.com", "avazal"],
  ["mail.google.com", "email"],
];

const kindOf = (target: string) => {
  if (target.startsWith("mailto:")) {
    return "email";
  }
  const host = URL.canParse(target) ? new URL(target).hostname : "";
  return (
    HOST_KINDS.find(
      ([suffix]) => host === suffix || host.endsWith(`.${suffix}`)
    )?.[1] ?? "other"
  );
};

export const linkKinds = (text: string): readonly string[] =>
  [
    ...new Set([...text.matchAll(SLACK_LINK)].map(([, url]) => kindOf(url))),
  ].sort();
