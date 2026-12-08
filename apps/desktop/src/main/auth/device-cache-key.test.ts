import { describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeDeviceCacheKey } from "./device-cache-key";

const cipher = {
  available: () => true,
  decrypt: (sealed: Buffer) => sealed.toString(),
  encrypt: (key: string) => Buffer.from(key),
};

const keyFile = () => join(mkdtempSync(join(tmpdir(), "device-key-")), "k");

describe("device cache key", () => {
  test("overlapping first reads mint one key and keep it", async () => {
    const file = keyFile();
    const read = makeDeviceCacheKey(() => file, cipher);
    const [first, second] = await Promise.all([read(), read()]);
    expect([first === second, readFileSync(file, "utf8") === first]).toEqual([
      true,
      true,
    ]);
    expect(await makeDeviceCacheKey(() => file, cipher)()).toBe(first);
  });

  test("a failed read is retried on the next call", async () => {
    let available = false;
    const read = makeDeviceCacheKey(keyFile, {
      ...cipher,
      available: () => available,
    });
    await expect(read()).rejects.toMatchObject({
      _tag: "SecureStorageUnavailable",
      message: "Secure storage is unavailable",
    });
    available = true;
    expect(await read()).toHaveLength(44);
  });

  test("an unreadable key is logged before a new one replaces it", async () => {
    const file = keyFile();
    writeFileSync(file, "sealed");
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    const key = await makeDeviceCacheKey(() => file, {
      ...cipher,
      decrypt: () => {
        throw new Error("keychain locked");
      },
    })();
    expect([key.length, logged.mock.calls.length]).toEqual([44, 1]);
    logged.mockRestore();
  });
});
