import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const API = process.env.INFISICAL_API_URL ?? "https://app.infisical.com/api";
const ENVIRONMENTS = ["contract", "slack", "namespace"] as const;
const clientId = process.env.INFISICAL_E2E_CLIENT_ID;
const clientSecret = process.env.INFISICAL_E2E_CLIENT_SECRET;
const projectId = process.env.INFISICAL_E2E_PROJECT_ID;
const out = resolve(import.meta.dirname, "../../.e2e");

interface RawSecret {
  readonly secretKey: string;
  readonly secretValue: string;
}

if (!(clientId && clientSecret && projectId)) {
  process.stdout.write("no Infisical e2e identity; hermetic tiers only\n");
  process.exit(0);
}

const login = await fetch(`${API}/v1/auth/universal-auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ clientId, clientSecret }),
});
if (!login.ok) {
  throw new Error(`Infisical login failed with ${login.status}`);
}
const { accessToken } = (await login.json()) as { accessToken: string };

const secretsFor = async (environment: string) => {
  const url = new URL(`${API}/v3/secrets/raw`);
  url.searchParams.set("workspaceId", projectId);
  url.searchParams.set("environment", environment);
  url.searchParams.set("secretPath", "/");
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(
      `Infisical ${environment} read failed with ${response.status}`
    );
  }
  return ((await response.json()) as { secrets: RawSecret[] }).secrets;
};

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

mkdirSync(out, { recursive: true, mode: 0o700 });
for (const environment of ENVIRONMENTS) {
  const secrets = await secretsFor(environment);
  const path = join(out, `${environment}.env`);
  writeFileSync(
    path,
    secrets
      .map((secret) => `${secret.secretKey}=${quote(secret.secretValue)}`)
      .join("\n"),
    { mode: 0o600 }
  );
  process.stdout.write(`${environment}: ${secrets.length} secrets\n`);
}
