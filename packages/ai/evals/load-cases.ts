import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { ClassifyCaseFile } from "./classify-case";
import { DraftCaseFile } from "./draft-case";

const CLASSIFY_DIR = join(import.meta.dir, "classify");

const CLASSIFY_FILES = [
  "needs-reply.json",
  "person-no-reply.json",
  "automated.json",
  "hard.json",
  "labels.json",
  "injection.json",
] as const;

export const readJson = (path: string) =>
  Effect.promise(() => readFile(path, "utf8")).pipe(
    Effect.map((text) => JSON.parse(text) as unknown)
  );

export const loadClassifyCases = Effect.forEach(CLASSIFY_FILES, (file) =>
  readJson(join(CLASSIFY_DIR, file)).pipe(
    Effect.flatMap(Schema.decodeUnknown(ClassifyCaseFile))
  )
).pipe(Effect.map((files) => files.flat()));

export const loadDraftCases = readJson(
  join(import.meta.dir, "drafts", "cases.json")
).pipe(Effect.flatMap(Schema.decodeUnknown(DraftCaseFile)));
