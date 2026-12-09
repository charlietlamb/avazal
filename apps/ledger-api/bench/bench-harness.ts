import "../../../scripts/e2e/offline-guard.mjs";
import type { KeyProvider } from "@avazal/crypto/keys/key-provider";
import type { DatabaseConfig } from "@avazal/db-client/database-config";
import { ConfigProvider, type Layer } from "effect";
import { harnessWithSetup } from "../tests/support/harness";

export const benchHarness = <R, E>(
  provider: Layer.Layer<KeyProvider>,
  setup: Layer.Layer<R, E, DatabaseConfig>,
  fixtures?: ConfigProvider.ConfigProvider
) => {
  const url = process.env.TEST_DATABASE_URL;
  const database = url && URL.canParse(url) ? new URL(url) : undefined;
  if (
    !(
      url &&
      database &&
      ["postgres:", "postgresql:"].includes(database.protocol) &&
      ["127.0.0.1", "[::1]", "localhost"].includes(database.hostname)
    ) ||
    database.search
  ) {
    throw new Error("Run the local benchmark with scripts/e2e/services.sh");
  }
  const config = ConfigProvider.fromMap(new Map([["TEST_DATABASE_URL", url]]));
  return harnessWithSetup(
    provider,
    setup,
    fixtures ? ConfigProvider.orElse(fixtures, () => config) : config
  );
};
