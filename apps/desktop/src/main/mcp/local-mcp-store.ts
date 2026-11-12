import { readFile, writeFile } from "node:fs/promises";
import { AgentIdentityId } from "@avazal/schema/agents/identity";
import { Option, Schema } from "effect";
import type { Cipher } from "../auth/cookie-jar";
import { missingFile } from "../media/missing-file";

const StoredKey = Schema.Struct({ id: Schema.String, secret: Schema.String });
export type StoredKey = typeof StoredKey.Type;

const StoredMcp = Schema.Struct({
  remembered: Schema.Record({ key: Schema.String, value: AgentIdentityId }),
  credentials: Schema.optionalWith(
    Schema.Record({ key: Schema.String, value: StoredKey }),
    { default: () => ({}) }
  ),
});
type StoredMcp = typeof StoredMcp.Type;

const decodeStored = Schema.decodeUnknownOption(Schema.parseJson(StoredMcp));
const EMPTY: StoredMcp = { remembered: {}, credentials: {} };

const read = (file: string, cipher: Cipher) =>
  readFile(file)
    .then((sealed) => cipher.decrypt(sealed))
    .then((text) => Option.getOrElse(decodeStored(text), () => EMPTY))
    .catch((error: unknown) => {
      if (!missingFile(error)) {
        console.error(`local mcp settings unreadable: ${String(error)}`);
      }
      return EMPTY;
    });

export const openLocalMcpStore = async (file: string, cipher: Cipher) => {
  let stored = (await cipher.available()) ? await read(file, cipher) : EMPTY;
  const update = async (change: (current: StoredMcp) => StoredMcp) => {
    stored = change(stored);
    await writeFile(file, await cipher.encrypt(JSON.stringify(stored)), {
      mode: 0o600,
    });
  };
  return {
    rememberedFor: (client: string) => stored.remembered[client],
    keyFor: (identityId: string) => stored.credentials[identityId],
    remember: (client: string, identityId: AgentIdentityId) =>
      update((current) => ({
        ...current,
        remembered: { ...current.remembered, [client]: identityId },
      })),
    saveKey: (identityId: string, key: StoredKey) =>
      update((current) => ({
        ...current,
        credentials: { ...current.credentials, [identityId]: key },
      })),
    clients: () =>
      Object.entries(stored.remembered).map(([client, identityId]) => ({
        client,
        identityId,
      })),
    forget: (client: string) =>
      update((current) => {
        const { [client]: _dropped, ...remembered } = current.remembered;
        return { ...current, remembered };
      }),
    forgetKey: (identityId: string) =>
      update((current) => {
        const { [identityId]: _dropped, ...credentials } = current.credentials;
        return { ...current, credentials };
      }),
    forgetKeys: () => update((current) => ({ ...current, credentials: {} })),
  };
};

export type LocalMcpStore = Awaited<ReturnType<typeof openLocalMcpStore>>;
