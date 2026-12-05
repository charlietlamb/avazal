import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { Schema } from "effect";
import { requireConfirmOptIn } from "../../confirm/opt-in";
import type { V2Split } from "./spec";

type HeldSplit = Exclude<V2Split, "dev">;
export type HeldInputs = Readonly<Record<string, string>>;

export const MANIFEST = new URL("manifest.json", import.meta.url);

export const heldDir = (split: HeldSplit) =>
  new URL(`held/${split}/`, import.meta.url);

export const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const heldInputs = (dir: URL): HeldInputs =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((name) => statSync(new URL(name, dir)).isFile())
      .toSorted()
      .map((name) => [name, sha256(readFileSync(new URL(name, dir), "utf8"))])
  );

const Declared = Schema.Struct({
  held: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.Record({ key: Schema.String, value: Schema.String }),
    })
  ),
});

const declaredHeld = (split: HeldSplit): HeldInputs =>
  Schema.decodeUnknownSync(Schema.parseJson(Declared))(
    readFileSync(MANIFEST, "utf8")
  ).held?.[split] ?? {};

export const verifyHeld = (
  split: HeldSplit,
  dir: URL,
  declared: HeldInputs
) => {
  const present = heldInputs(dir);
  const problems = [
    ...Object.entries(declared).flatMap(([name, digest]) => {
      if (present[name] === undefined) {
        return [`missing ${name} (sha256 ${digest})`];
      }
      return present[name] === digest
        ? []
        : [`${name} is sha256 ${present[name]}, manifest declares ${digest}`];
    }),
    ...Object.keys(present)
      .filter((name) => declared[name] === undefined)
      .map((name) => `${name} is not declared in the manifest`),
  ];
  if (problems.length > 0) {
    throw new Error(
      `v2 ${split}: held inputs do not match manifest.json, so the split cannot be rebuilt here: ${problems.join("; ")}`
    );
  }
};

export const heldPresent = (split: HeldSplit) => existsSync(heldDir(split));

export const HELD_REBUILD_OPT_IN = "LEDGER_REBUILD_HELD_TEST";

export const heldRebuildOptedIn = () => Bun.env[HELD_REBUILD_OPT_IN] === "1";

export const openHeld = (
  split: HeldSplit,
  dir: () => URL,
  declared: HeldInputs,
  optedIn = heldRebuildOptedIn()
) => {
  if (split === "confirm") {
    requireConfirmOptIn("v2 confirm");
  } else if (!optedIn) {
    throw new Error(
      `v2 test reads the held test inputs: only the holder opens it, with ${HELD_REBUILD_OPT_IN}=1`
    );
  }
  const at = dir();
  if (!existsSync(at)) {
    throw new Error(
      `v2 ${split} is held by the benchmark thread; only dev is open (its inputs are not committed: ${Object.keys(declared).join(", ") || "none declared"})`
    );
  }
  verifyHeld(split, at, declared);
};

export const requireOpen = (split: V2Split) => {
  if (split !== "dev") {
    openHeld(split, () => heldDir(split), declaredHeld(split));
  }
};
