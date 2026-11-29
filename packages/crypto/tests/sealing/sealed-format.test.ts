import { describe, expect, test } from "bun:test";
import { bytea } from "@avazal/db/schema/crypto/columns";
import { pgTable, text } from "drizzle-orm/pg-core";
import { Redacted, Schema } from "effect";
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
import { openRow } from "../../src/sealing/sealed-row";
import { sealedTable } from "../../src/sealing/sealed-table";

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

const CARD_BEFORE = {
  title:
    "010c57d03a7740440290552dc61145fb2dee65806c0a06a777b1e4a694b5759d8cf22a8adf1c01ccbc66725555cd0c3c24a91b813696ba28b24b0dd2417b988917a4",
  owner:
    "010c57d03a7740440290552dc61145fb2d55b20421546c09c5f04f7479006a3d40bbf27ab196784d0bfffd9bb8af19ca19f9e66bcf0436eb3409ab93f1",
  labels:
    "010c57d03a7740440290552dc61145fb2d24d19addf0dde665fb70850f6c8848db473360ed71985b346c994dc30e52af38bd83f9e12c311bdcc8ab0d72f50a0654b962e799f1",
  ownerLookup:
    "0c57d03a7740440290552dc61145fb2dd35977589a58650a81d4f7aa9ab3e485",
};

const cards = pgTable("cards", {
  orgId: text("org_id").notNull(),
  id: text("id").notNull(),
  title: bytea("title_sealed").notNull(),
  owner: bytea("owner"),
  labels: bytea("labels").notNull(),
  ownerLookup: bytea("owner_lookup"),
});

const Cards = sealedTable(cards, {
  scope: ["orgId", orgScope],
  rowId: ["orgId", "id", "ownerLookup"],
  sealedAs: "board_cards",
  cells: {
    title: Schema.String,
    owner: Schema.NullOr(Schema.String),
    labels: Schema.Array(
      Schema.Struct({ name: Schema.String, rank: Schema.Number })
    ),
  },
  lookups: { ownerLookup: { from: "owner", value: (cells) => cells.owner } },
});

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

  test("a row sealed by an earlier build opens to the same values and AAD", () => {
    const stored = {
      orgId: "org_a",
      id: "c1",
      title: Buffer.from(CARD_BEFORE.title, "hex"),
      owner: Buffer.from(CARD_BEFORE.owner, "hex"),
      labels: Buffer.from(CARD_BEFORE.labels, "hex"),
      ownerLookup: Buffer.from(CARD_BEFORE.ownerLookup, "hex"),
    };
    expect(openRow(Cards, fixedKeys(), stored)).toEqual({
      ...stored,
      title: "Quarterly roadmap ✓",
      owner: "Maya@Example.com",
      labels: [{ name: "ops", rank: 2 }],
    });
    expect(Cards.rowAad(stored)("title")).toBe(
      `board_cards:title_sealed:org_a/c1/${CARD_BEFORE.ownerLookup}`
    );
    expect(Cards.aad("owner", stored)).toBe(
      `board_cards:owner:org_a/c1/${CARD_BEFORE.ownerLookup}`
    );
  });

  test("an opened value is a plain byte array of exactly the plaintext", () => {
    const opened = openEnvelope(
      Redacted.value(fixedKeys().current.content),
      AAD,
      Buffer.from(SEALED_BEFORE, "hex")
    );
    expect(opened.constructor).toBe(Uint8Array);
    expect(opened.byteLength).toBe("Quarterly roadmap".length);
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
