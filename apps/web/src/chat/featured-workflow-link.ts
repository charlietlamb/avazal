const SHORTCUT_PATH = /^\/shortcuts\/(Ft[A-Za-z0-9]+)\/?$/;

export const workflowTriggerFromLink = (value: string) => {
  if (!URL.canParse(value)) {
    return null;
  }
  const url = new URL(value);
  return url.protocol === "https:" &&
    url.hostname === "slack.com" &&
    !url.username &&
    !url.password
    ? (SHORTCUT_PATH.exec(url.pathname)?.[1] ?? null)
    : null;
};
