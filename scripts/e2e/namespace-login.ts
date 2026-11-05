import { execFileSync } from "node:child_process";
import { createSign } from "node:crypto";

const AUDIENCE = "federation.namespaceapis.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const key = JSON.parse(process.env.GCP_SA_KEY_JSON ?? "null") as {
  client_email: string;
  private_key: string;
} | null;
const tenant = process.env.NSC_TENANT_ID;

if (key === null || !tenant) {
  process.stdout.write("no Namespace federation identity; skipping\n");
  process.exit(0);
}

const base64url = (value: string | Buffer) =>
  (typeof value === "string" ? Buffer.from(value) : value).toString(
    "base64url"
  );

const now = Math.floor(Date.now() / 1000);
const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
const claims = base64url(
  JSON.stringify({
    iss: key.client_email,
    sub: key.client_email,
    aud: TOKEN_URL,
    target_audience: AUDIENCE,
    iat: now,
    exp: now + 600,
  })
);
const signature = createSign("RSA-SHA256")
  .update(`${header}.${claims}`)
  .sign(key.private_key);
const assertion = `${header}.${claims}.${base64url(signature)}`;

const response = await fetch(TOKEN_URL, {
  method: "POST",
  body: new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  }),
});
if (!response.ok) {
  throw new Error(`Google ID token request failed with ${response.status}`);
}
const { id_token: idToken } = (await response.json()) as { id_token: string };

execFileSync(
  "nsc",
  [
    "auth",
    "exchange-oidc-token",
    "--token",
    idToken,
    "--tenant_id",
    tenant,
    "--duration",
    process.env.NSC_TOKEN_DURATION ?? "6h",
  ],
  { stdio: ["ignore", "inherit", "inherit"] }
);
