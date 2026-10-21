const DEFAULT_SCOPES: readonly string[] = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.modify",
];

const REFRESH_PREFIX = "fake-refresh-";

export interface Grant {
  readonly email: string;
  readonly scopes: readonly string[];
}

export interface ConsentState {
  readonly codes: Map<string, Grant>;
  denied: ReadonlySet<string>;
  readonly granted: Map<string, ReadonlySet<string>>;
  nextIdentity: string | undefined;
  refuseNext: boolean;
  readonly requested: (readonly string[])[];
  signedInAs: string | undefined;
  readonly tokens: Map<string, Grant>;
}

export const makeConsentState = (): ConsentState => ({
  codes: new Map(),
  denied: new Set(),
  granted: new Map(),
  nextIdentity: undefined,
  refuseNext: false,
  requested: [],
  signedInAs: undefined,
  tokens: new Map(),
});

const SCOPE_SEPARATOR = /\s+/;

const grantedTo = (consentState: ConsentState, email: string) => {
  const granted = consentState.granted.get(email);
  return granted && granted.size > 0 ? [...granted] : DEFAULT_SCOPES;
};

export const refreshTokenOf = (email: string) => `${REFRESH_PREFIX}${email}`;

export const consent = (
  consentState: ConsentState,
  owner: string,
  url: URL
): URL => {
  const redirect = new URL(url.searchParams.get("redirect_uri") ?? "");
  redirect.searchParams.set("state", url.searchParams.get("state") ?? "");
  if (consentState.refuseNext) {
    consentState.refuseNext = false;
    redirect.searchParams.set("error", "access_denied");
    return redirect;
  }
  const requested = (url.searchParams.get("scope") ?? "")
    .split(SCOPE_SEPARATOR)
    .filter(Boolean);
  consentState.requested.push(requested);
  const email = consentState.nextIdentity ?? consentState.signedInAs ?? owner;
  consentState.nextIdentity = undefined;
  const incremental = url.searchParams.get("include_granted_scopes") === "true";
  const previous = consentState.granted.get(email) ?? new Set<string>();
  const asked = incremental
    ? [...new Set([...previous, ...requested])]
    : requested;
  const scopes = asked.filter((scope) => !consentState.denied.has(scope));
  consentState.denied = new Set();
  consentState.granted.set(email, new Set(scopes));
  const code = `consent-${consentState.codes.size + 1}`;
  consentState.codes.set(code, { email, scopes });
  redirect.searchParams.set("code", code);
  return redirect;
};

export const grantFor = (
  consentState: ConsentState,
  owner: string,
  code: string | null
): Grant =>
  (code === null ? undefined : consentState.codes.get(code)) ?? {
    email: owner,
    scopes: grantedTo(consentState, owner),
  };

export const refreshedGrant = (
  consentState: ConsentState,
  owner: string,
  refreshToken: string | null
): Grant => {
  const email = refreshToken?.startsWith(REFRESH_PREFIX)
    ? refreshToken.slice(REFRESH_PREFIX.length)
    : owner;
  return { email, scopes: grantedTo(consentState, email) };
};

export const bearerOf = (request: Request) =>
  request.headers.get("authorization")?.replace("Bearer ", "");
