import { Config, Effect, Option, Redacted } from "effect";

export const STAFF_ORIGIN = "https://admin.avazal.com";
export const STAFF_HOST = new URL(STAFF_ORIGIN).host;
export const CALLBACK = "/staff/callback";

const sessionKey = /^[a-fA-F0-9]{64}$/;
const googleSubject = /^[0-9]{10,32}$/;

const isDatabaseUrl = (value: string) => {
  const url = URL.parse(value);
  return (
    url !== null &&
    (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
    url.hostname.length > 0 &&
    url.pathname.length > 1
  );
};

export const staffConfig = Config.all({
  clientId: Config.string("STAFF_GOOGLE_CLIENT_ID"),
  clientSecret: Config.redacted("STAFF_GOOGLE_CLIENT_SECRET"),
  key: Config.redacted("STAFF_SESSION_KEY"),
  subjects: Config.string("STAFF_GOOGLE_SUBJECTS"),
  database: Config.redacted("STAFF_DATABASE_URL"),
}).pipe(
  Effect.option,
  Effect.map(
    Option.filter(
      ({ clientId, clientSecret, database, key, subjects }) =>
        clientId.endsWith(".apps.googleusercontent.com") &&
        Redacted.value(clientSecret).length > 0 &&
        isDatabaseUrl(Redacted.value(database)) &&
        sessionKey.test(Redacted.value(key)) &&
        subjects.length <= 1024 &&
        subjects.split(",").every((subject) => googleSubject.test(subject))
    )
  ),
  Effect.map(
    Option.map(({ clientId, clientSecret, database, key, subjects }) => ({
      clientId,
      clientSecret,
      database,
      key: Buffer.from(Redacted.value(key), "hex"),
      allowed: new Set(subjects.split(",")),
    }))
  )
);

export type StaffConfig = Option.Option.Value<
  Effect.Effect.Success<typeof staffConfig>
>;
