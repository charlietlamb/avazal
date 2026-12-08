import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const API = process.env.INFISICAL_API_URL ?? "https://app.infisical.com/api";
const environment = process.env.INFISICAL_E2E_ENV ?? "dev";
const secretPath = process.env.INFISICAL_E2E_PATH ?? "/e2e";
const clientId = process.env.INFISICAL_E2E_CLIENT_ID;
const clientSecret = process.env.INFISICAL_E2E_CLIENT_SECRET;
const projectId = process.env.INFISICAL_E2E_PROJECT_ID;
const recursive = process.env.INFISICAL_E2E_RECURSIVE === "1";
const out = resolve(import.meta.dirname, "../../.e2e");

interface RawSecret {
  readonly secretKey: string;
  readonly secretValue: string;
}

const proxyAuth = process.env.INFISICAL_E2E_PROXY_AUTH === "1";
const token = process.env.INFISICAL_E2E_TOKEN;

if (!(projectId && (proxyAuth || token || (clientId && clientSecret)))) {
  process.stdout.write("no Infisical e2e identity; hermetic tiers only\n");
  process.exit(0);
}

const authorization = async (): Promise<Record<string, string>> => {
  if (proxyAuth) {
    return {};
  }
  if (token) {
    return { Authorization: `Bearer ${token}` };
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
  return { Authorization: `Bearer ${accessToken}` };
};

const readSecrets = async () => {
  const url = new URL(`${API}/v3/secrets/raw`);
  url.searchParams.set("workspaceId", projectId);
  url.searchParams.set("environment", environment);
  url.searchParams.set("secretPath", secretPath);
  url.searchParams.set("recursive", String(recursive));
  const response = await fetch(url, { headers: await authorization() });
  if (!response.ok) {
    throw new Error(
      `Infisical ${environment}${secretPath} read failed with ${response.status}`
    );
  }
  return ((await response.json()) as { secrets: RawSecret[] }).secrets;
};

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

mkdirSync(out, { recursive: true, mode: 0o700 });
const secrets = await readSecrets();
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
