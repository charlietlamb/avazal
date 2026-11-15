import { Record, Schema } from "effect";
import { scopeSet } from "./oauth-scope";

export const Capability = Schema.Literal("mail", "calendar");
export type Capability = typeof Capability.Type;

const IDENTITY_SCOPES = ["openid", "email", "profile"] as const;

const CAPABILITY_SCOPES: Record<Capability, readonly string[]> = {
  mail: ["https://www.googleapis.com/auth/gmail.modify"],
  calendar: [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.readonly",
  ],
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
  const held = needed.filter((required) => granted.has(required)).length;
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
