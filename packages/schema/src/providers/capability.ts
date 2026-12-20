import { Record, Schema } from "effect";
import { scopeSet } from "./oauth-scope";

export const Capability = Schema.Literal("mail", "calendar");
export type Capability = typeof Capability.Type;

const IDENTITY_SCOPES = ["openid", "email", "profile"] as const;

const GOOGLE_SCOPE = "https://www.googleapis.com/auth";
const CALENDAR_READONLY = `${GOOGLE_SCOPE}/calendar.readonly`;

const CAPABILITY_SCOPES: Record<Capability, readonly string[]> = {
  mail: [`${GOOGLE_SCOPE}/gmail.modify`],
  calendar: [
    `${GOOGLE_SCOPE}/calendar.events`,
    `${GOOGLE_SCOPE}/calendar.calendarlist.readonly`,
  ],
};

const LEGACY_COVER: Readonly<Record<string, string>> = {
  [`${GOOGLE_SCOPE}/calendar.calendarlist.readonly`]: CALENDAR_READONLY,
};

const holds = (granted: ReadonlySet<string>, required: string): boolean => {
  const legacy = LEGACY_COVER[required];
  return granted.has(required) || (legacy !== undefined && granted.has(legacy));
};

export const scopesFor = (
  capabilities: readonly Capability[]
): readonly string[] => [
  ...new Set([
    ...IDENTITY_SCOPES,
    ...capabilities.flatMap((capability) => CAPABILITY_SCOPES[capability]),
  ]),
];

export const GrantState = Schema.Literal("granted", "partial", "missing");
export type GrantState = typeof GrantState.Type;

export const grantState = (
  scope: string | null,
  capability: Capability
): GrantState => {
  const granted = scopeSet(scope);
  const needed = CAPABILITY_SCOPES[capability];
  const held = needed.filter((required) => holds(granted, required)).length;
  if (held === needed.length) {
    return "granted";
  }
  return held === 0 ? "missing" : "partial";
};

export const grantsOf = (
  scope: string | null
): Record<Capability, GrantState> =>
  Record.map(CAPABILITY_SCOPES, (_, capability) =>
    grantState(scope, capability)
  );

export const hasCapability = (
  scope: string | null,
  capability: Capability
): boolean => grantState(scope, capability) === "granted";

export const hasGmailSyncScope = (scope: string | null): boolean => {
  const granted = scopeSet(scope);
  return (
    granted.has("https://mail.google.com/") ||
    CAPABILITY_SCOPES.mail.every((required) => holds(granted, required))
  );
};
