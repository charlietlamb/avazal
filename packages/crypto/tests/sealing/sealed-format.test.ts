import { describe, expect, test } from "bun:test";
import { Redacted } from "effect";
import {
  indexTerms,
  LOOKUP_KEY_ID_OFFSET,
  lookupHash,
} from "../../src/blind/blind-index";
import { DataKeyId, KEY_ID_BYTES } from "../../src/keys/data-keys/data-key-id";
import { deriveKeyMaterial } from "../../src/keys/key-material";
import { orgScope } from "../../src/scopes/scope";
import type { ScopeKeys } from "../../src/scopes/scope-keys";
import {
  ENVELOPE_KEY_ID_OFFSET,
  envelopeKeyId,
  openEnvelope,
} from "../../src/sealing/envelope";

const KEY_ID = DataKeyId.make("0c57d03a-7740-4402-9055-2dc61145fb2d");
const AAD = "notes:title:org_a/n1";
const SEALED_BEFORE =
  "010c57d03a7740440290552dc61145fb2d41678cdfa92d500c3d41430f14dd6deb1801687efa4ff2612e71c106b68423da2ce1385526ec0bc82b2812cb7a";
const LOOKUP_BEFORE =
  "0c57d03a7740440290552dc61145fb2da1614d3cd0213c0e2c2a28604ff3a9d3";
const TERMS_BEFORE = [
  1_454_158_674, -1_896_004_409, -2_015_564_686, -129_195_007, -975_842_770,
  900_479_935, 664_227_820, -1_315_635_315,
];

const fixedKeys = (): ScopeKeys => {
  const material = deriveKeyMaterial(
    KEY_ID,
    Redacted.make(Buffer.alloc(32, 7))
  );
  return {
    scope: orgScope("org_a"),
    current: material,
    live: [material],
    destroyed: new Set(),
    seals: { pending: 0 },
  };
};

describe("sealed format", () => {
  test("a value sealed by an earlier build still opens", () => {
    const keys = fixedKeys();
    const opened = openEnvelope(
      Redacted.value(keys.current.content),
      AAD,
      Buffer.from(SEALED_BEFORE, "hex")
    );
    expect(new TextDecoder().decode(opened)).toBe("Quarterly roadmap");
  });

  test("lookup hashes and search terms match an earlier build", () => {
    const keys = fixedKeys();
    expect(
      Buffer.from(lookupHash(keys, "Ada@Example.com")).toString("hex")
    ).toBe(LOOKUP_BEFORE);
    expect(indexTerms(keys, ["Quarterly roadmap"], ["inbox"])).toEqual(
      TERMS_BEFORE
    );
  });

  test("key ids sit where the reseal SQL looks for them", () => {
    const sealed = Buffer.from(SEALED_BEFORE, "hex");
    const lookup = Buffer.from(LOOKUP_BEFORE, "hex");
    const keyBytes = fixedKeys().current.idBytes;
    expect(envelopeKeyId(sealed).equals(keyBytes)).toBe(true);
    expect(
      sealed
        .subarray(ENVELOPE_KEY_ID_OFFSET, ENVELOPE_KEY_ID_OFFSET + KEY_ID_BYTES)
        .equals(keyBytes)
    ).toBe(true);
    expect(
      lookup
        .subarray(LOOKUP_KEY_ID_OFFSET, LOOKUP_KEY_ID_OFFSET + KEY_ID_BYTES)
        .equals(keyBytes)
    ).toBe(true);
  });
});
