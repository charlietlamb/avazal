import { readFileSync } from "node:fs";
import { gunzipSync } from "bun";
import { Schema } from "effect";
import { Snapshot } from "./snapshot-schema";

const decodeSnapshot = Schema.decodeUnknownSync(Snapshot);

export const loadSnapshot = (): Snapshot =>
  decodeSnapshot(
    JSON.parse(
      new TextDecoder().decode(
        gunzipSync(readFileSync(`${import.meta.dir}/snapshot.json.gz`))
      )
    )
  );
