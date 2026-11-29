import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findLeaks, findLeaksInDir } from "../../src/property/leaks";

const FAKE_BOT = ["xoxb", "1234567890", "abcdefghijKLMNOP"].join("-");
const FAKE_KEY = `avz_${"k".repeat(24)}`;
const dir = mkdtempSync(join(tmpdir(), "l7-leaks-"));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("log leak scan (LK-14)", () => {
  test("finds tokens and keys without echoing them", () => {
    const leaks = findLeaks(
      "server.log",
      `level=INFO posting with ${FAKE_BOT} for run\nkey=${FAKE_KEY} ok`
    );
    expect(leaks.map((leak) => leak.kind)).toEqual([
      "slack token",
      "agent key",
    ]);
    for (const leak of leaks) {
      expect(leak.excerpt).not.toContain(FAKE_BOT);
      expect(leak.excerpt).not.toContain(FAKE_KEY);
    }
  });

  test("covers current key shapes", () => {
    const body = "Ab_9-".repeat(8);
    const kinds = (text: string) =>
      findLeaks("model.log", text).map((leak) => leak.kind);
    expect(kinds(`key sk-proj-${body} end`)).toEqual(["openai key"]);
    expect(kinds(`key sk-svcacct-${body} end`)).toEqual(["openai key"]);
    expect(kinds(`key sk-admin-${body} end`)).toEqual(["openai key"]);
    expect(kinds(`key sk-ant-api03-${body} end`)).toEqual(["anthropic key"]);
    expect(
      kinds(`refresh ${["xoxe", "1", "AbCdEfGhIjKlMnOp"].join("-")} end`)
    ).toEqual(["slack token"]);
    expect(kinds(`authorization: bearer ${"t".repeat(32)}`)).toEqual([
      "bearer header",
    ]);
  });

  test("ignores Avazal's own MIME boundaries and upload ids", () => {
    const mail = [
      'Content-Type: multipart/mixed; boundary="=_avz_mixed_mmid_abc_acme_test"',
      "--=_avz_mixed_mmid_abc_acme_test",
      "X-Upload: avz_upload_mmid_abc_acme_test_long_enough",
    ].join("\n");
    expect(findLeaks("mail.log", mail)).toEqual([]);
  });

  test("finds planted message text", () => {
    const leaks = findLeaks("web.log", "rendered rt-env [rt-env] body", [
      "[rt-env]",
    ]);
    expect(leaks).toEqual([
      {
        source: "web.log",
        kind: "planted text",
        excerpt: "rendered rt-env [rt-env] body",
      },
    ]);
  });

  test("clean logs report nothing", () => {
    expect(
      findLeaks("server.log", "level=INFO run=arun_123 tokens=redacted", [
        "[rt-env]",
      ])
    ).toEqual([]);
  });

  test("scans every file in a log directory, nested ones included", () => {
    mkdirSync(join(dir, "nested"));
    writeFileSync(join(dir, "server.log"), "nothing here");
    writeFileSync(join(dir, "nested", "slack.log"), `token ${FAKE_BOT}`);
    const leaks = findLeaksInDir(dir);
    expect(leaks).toHaveLength(1);
    expect(leaks[0]?.source).toBe(join(dir, "nested", "slack.log"));
  });
});
