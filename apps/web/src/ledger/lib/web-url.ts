const WEB_PROTOCOLS = new Set(["http:", "https:"]);

export const webUrl = (value: string | undefined) =>
  value !== undefined &&
  URL.canParse(value) &&
  WEB_PROTOCOLS.has(new URL(value).protocol)
    ? value
    : undefined;
