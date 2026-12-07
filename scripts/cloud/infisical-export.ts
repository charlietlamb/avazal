import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, hasCredentials, type InfisicalIdentity } from "./infisical";

const [out, ...folders] = process.argv.slice(2);
const environment = process.env.INFISICAL_ENV ?? "prod";
const identity = {
  projectId:
    process.env.INFISICAL_PROJECT_ID ??
    (
      JSON.parse(
        readFileSync(
          resolve(import.meta.dirname, "../../.infisical.json"),
          "utf8"
        )
      ) as { workspaceId: string }
    ).workspaceId,
  clientId: process.env.INFISICAL_CLIENT_ID,
  clientSecret: process.env.INFISICAL_CLIENT_SECRET,
  token: process.env.INFISICAL_TOKEN,
};

if (!(out && folders.length > 0)) {
  throw new Error(
    "usage: bun scripts/cloud/infisical-export.ts <dir> <folder>..."
  );
}
if (!hasCredentials(identity)) {
  throw new Error(
    "set INFISICAL_CLIENT_ID and INFISICAL_CLIENT_SECRET, or INFISICAL_TOKEN"
  );
}

const client = await connect(identity as InfisicalIdentity);
const present = await client.folders(environment, "/");
const skipped = present.filter((folder) => !folders.includes(folder));
if (skipped.length > 0) {
  process.stderr.write(
    `infisical: ${environment} folders not synced: ${skipped.join(" ")}\n`
  );
}

const seen = new Map<string, string>();
for (const folder of folders.filter((name) => present.includes(name))) {
  for (const { secretKey, secretValue } of await client.secrets(
    environment,
    `/${folder}`,
    true
  )) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(secretKey)) {
      throw new Error(`/${folder} has a key that is not a variable name`);
    }
    const other = seen.get(secretKey);
    if (other) {
      throw new Error(`${secretKey} is in both /${other} and /${folder}`);
    }
    seen.set(secretKey, folder);
    writeFileSync(join(out, secretKey), secretValue, { mode: 0o600 });
    process.stdout.write(`${secretKey}\t${folder}\n`);
  }
}
