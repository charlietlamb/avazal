import { PgClient } from "@effect/sql-pg";
import { Config, Effect, Layer, Redacted } from "effect";

const localUrl = Config.redacted("LEDGER_DATABASE_URL").pipe(
  Config.withDefault(
    Redacted.make("postgres://postgres:postgres@127.0.0.1:5433/ledger_spike")
  ),
  Config.validate({
    message:
      "Use a loopback Postgres URL for the dedicated ledger_spike database",
    validation: (url) => {
      const parsed = URL.parse(Redacted.value(url));
      return (
        parsed !== null &&
        ["postgres:", "postgresql:"].includes(parsed.protocol) &&
        ["127.0.0.1", "[::1]"].includes(parsed.hostname) &&
        parsed.pathname === "/ledger_spike" &&
        !parsed.search &&
        !parsed.hash
      );
    },
  })
);

export const LocalPostgresLive = Layer.unwrapEffect(
  Effect.map(localUrl, (url) =>
    PgClient.layer({
      url,
      maxConnections: 8,
      applicationName: "avazal-ledger-spike",
    })
  )
);
