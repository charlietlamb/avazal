const firstOf = (value: string | null) =>
  value?.split(",")[0]?.trim() || undefined;

export const publicOrigin = (request: Request) => {
  const url = new URL(request.url);
  const protocol =
    firstOf(request.headers.get("x-forwarded-proto")) ??
    url.protocol.slice(0, -1);
  const host = firstOf(request.headers.get("x-forwarded-host")) ?? url.host;
  return `${protocol}://${host}`;
};
