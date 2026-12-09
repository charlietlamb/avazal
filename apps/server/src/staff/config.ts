import { Config, Effect, Option, Redacted } from "effect";

export const APP_ORIGIN = "https://www.avazal.com";
export const STAFF_ORIGIN = "https://admin.avazal.com";
export const STAFF_HOST = new URL(STAFF_ORIGIN).host;
export const APP_SIGN_IN = `${APP_ORIGIN}/api/staff/sign-in`;
export const SESSION_HANDOFF = "/staff/session";

const isDatabaseUrl = (value: string) => {
  const url = URL.parse(value);
  return (
    url !== null &&
    (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
    url.hostname.length > 0 &&
    url.pathname.length > 1
  );
};

export const staffDatabase = Config.redacted("STAFF_DATABASE_URL").pipe(
  Effect.option,
  Effect.map(Option.filter((url) => isDatabaseUrl(Redacted.value(url))))
);

export interface StaffConfig {
  readonly cursorKey: Uint8Array;
  readonly database: Redacted.Redacted<string>;
}
