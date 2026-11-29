import { describe, expect, test } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Effect } from "effect";
import { LabelTexts } from "../src/repositories/label-texts";

const hmacOf = (organizationId: string, text: string) =>
  Effect.flatMap(SealedTables, (sealed) =>
    sealed.seal(LabelTexts, [
      {
        organizationId,
        messageSource: "chat",
        conversationId: "chcv_a",
        messageId: "1.0",
        text,
      },
    ])
  ).pipe(
    Effect.map(([row]) => Buffer.from(row?.textHmac ?? []).toString("hex"))
  );

describe("label text HMAC", () => {
  test("JV-03: the same text in two orgs gives different hashes", async () => {
    const [first, again, other, edited] = await Effect.runPromise(
      Effect.all([
        hmacOf("org_a", "checkout is down"),
        hmacOf("org_a", "checkout is down"),
        hmacOf("org_b", "checkout is down"),
        hmacOf("org_a", "checkout is down again"),
      ]).pipe(Effect.provide(CryptoMemoryLive))
    );
    expect(first).toHaveLength(64);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
    expect(edited).not.toBe(first);
  });
});
