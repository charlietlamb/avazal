const BEARER = /^Bearer[ \t]+([\x21-\x7e]+)$/i;

export const bearerToken = (headers: Headers) =>
  BEARER.exec(headers.get("authorization") ?? "")?.[1];
