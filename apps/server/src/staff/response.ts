export const staffResponse = (
  status: number,
  body: BodyInit | null = null,
  extra: HeadersInit = {},
  formAction = "'self'",
  nonce?: string
) => {
  const headers = new Headers({
    "cache-control": "no-store",
    "content-security-policy": `default-src 'none'; style-src 'self'; script-src ${nonce ? `'nonce-${nonce}'` : "'none'"}; form-action ${formAction}; base-uri 'none'; frame-ancestors 'none'`,
    "cross-origin-resource-policy": "same-origin",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-robots-tag": "noindex, nofollow",
  });
  if (typeof body === "string") {
    headers.set("content-type", "text/plain; charset=utf-8");
  }
  for (const [name, value] of new Headers(extra)) {
    if (name === "set-cookie") {
      headers.append(name, value);
    } else {
      headers.set(name, value);
    }
  }
  return new Response(body, { status, headers });
};

export const redirect = (location: string, source?: Response) => {
  const headers = new Headers({ location });
  for (const cookie of source?.headers.getSetCookie() ?? []) {
    headers.append("set-cookie", cookie);
  }
  return staffResponse(303, null, headers);
};

export const staffHtml = (
  status: number,
  body: string,
  formAction?: string,
  nonce?: string
) =>
  staffResponse(
    status,
    body,
    {
      "content-type": "text/html; charset=utf-8",
      "referrer-policy": "strict-origin-when-cross-origin",
    },
    formAction,
    nonce
  );
