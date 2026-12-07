import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { connect, hasCredentials, type InfisicalIdentity } from "./infisical";

const environment = process.env.INFISICAL_E2E_ENV ?? "dev";
const secretPath = process.env.INFISICAL_E2E_PATH ?? "/e2e";
const out = resolve(import.meta.dirname, "../../.e2e");
const identity = {
  projectId: process.env.INFISICAL_E2E_PROJECT_ID,
  clientId: process.env.INFISICAL_E2E_CLIENT_ID,
  clientSecret: process.env.INFISICAL_E2E_CLIENT_SECRET,
  token: process.env.INFISICAL_E2E_TOKEN,
  proxyAuth: process.env.INFISICAL_E2E_PROXY_AUTH === "1",
};

if (!hasCredentials(identity)) {
  process.stdout.write("no Infisical e2e identity; hermetic tiers only\n");
  process.exit(0);
}

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

mkdirSync(out, { recursive: true, mode: 0o700 });
const client = await connect(identity as InfisicalIdentity);
const secrets = await client.secrets(environment, secretPath);
writeFileSync(
  join(out, `${basename(secretPath) || environment}.env`),
  secrets
    .map((secret) => `${secret.secretKey}=${quote(secret.secretValue)}`)
    .join("\n"),
  { mode: 0o600 }
);
process.stdout.write(
  `${environment}${secretPath}: ${secrets.length} secrets\n`
);
