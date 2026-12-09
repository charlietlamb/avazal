import { randomBytes } from "node:crypto";
import { PRODUCT_ORIGIN } from "@avazal/config/product-activity";
import { memoryKeyProvider } from "@avazal/crypto/keys/memory-key-provider";

export const SITE = "http://www.localhost:3105";
export const API = "http://api.localhost:3200";
export const SECRET = "test-secret-at-least-32-characters-long";
export const SLACK_SIGNING_SECRET = "slack-signing-secret-for-tests";

export const HARNESS_CONFIG: ReadonlyMap<string, string> = new Map([
  ["BETTER_AUTH_SECRET", SECRET],
  ["BETTER_AUTH_URL", SITE],
  ["AUTH_TRUSTED_ORIGINS", `${SITE},${PRODUCT_ORIGIN}`],
  ["API_URL", API],
  ["LEDGER_CURSOR_KEY", "test-cursor-key"],
  ["LEDGER_SWEEP_SECONDS", "1"],
  ["SLACK_CLIENT_ID", "slack-client"],
  ["SLACK_CLIENT_SECRET", "slack-client-secret"],
  ["SLACK_SIGNING_SECRET", SLACK_SIGNING_SECRET],
]);

export const TEST_LEDGER_DATABASE_URL = "TEST_LEDGER_DATABASE_URL";
const TEST_MASTER_KEY = "TEST_LEDGER_MASTER_KEY";

process.env[TEST_MASTER_KEY] ??= randomBytes(32).toString("base64");

export const TestMemoryKeyProvider = memoryKeyProvider(
  Buffer.from(process.env[TEST_MASTER_KEY] ?? "", "base64")
);

export const SPIN_TOOL = "LEDGER_TEST_SPIN_TOOL";
