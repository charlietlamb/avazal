export interface CredentialPolicy {
  readonly added: Readonly<Record<string, string>>;
  readonly forwarded: readonly string[];
}

export const credentialHeaders = (
  request: Request,
  { added, forwarded }: CredentialPolicy
) => {
  const headers = new Headers({ "content-type": "application/json", ...added });
  for (const name of forwarded) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }
  return headers;
};
