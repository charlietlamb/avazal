const BEARER = /^Bearer\s+(\S+)$/i;

export const bearerToken = (headers: Headers) =>
  BEARER.exec(headers.get("authorization") ?? "")?.[1];
