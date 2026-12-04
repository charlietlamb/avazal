import { createHash } from "node:crypto";
import { Array as Arr, Context, Effect, Option, Schema } from "effect";
import type { OrgIndex } from "./org-index";
import { isAnchor } from "./subject-kind";

export class EmbedError extends Schema.TaggedError<EmbedError>()("EmbedError", {
  reason: Schema.String,
}) {}

export interface LinkEmbedderShape {
  readonly embed: (
    texts: readonly string[]
  ) => Effect.Effect<readonly Float32Array[], EmbedError>;
  readonly model: string;
}

export class LinkEmbedder extends Context.Tag("@avazal/ledger/LinkEmbedder")<
  LinkEmbedder,
  LinkEmbedderShape
>() {}

export type Vectors = ReadonlyMap<string, Float32Array>;

const TEXT_LIMIT = 1200;
const CHUNK = 64;

export const cosine = (a: Float32Array, b: Float32Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return sum;
};

export const semanticTexts = (index: OrgIndex) => {
  const texts = new Map<string, string>();
  for (const thread of index.threads.values()) {
    texts.set(thread.root, thread.text.trim().slice(0, TEXT_LIMIT));
  }
  for (const info of index.subjects.values()) {
    if (isAnchor(info.kind)) {
      texts.set(
        info.subject,
        `${info.title}\n${info.body.trim()}`.slice(0, TEXT_LIMIT)
      );
    }
  }
  return texts;
};

const hashOf = (text: string) =>
  createHash("sha256").update(text).digest("base64url").slice(0, 22);

export const embedTexts = (texts: ReadonlyMap<string, string>) =>
  Effect.gen(function* () {
    const embedder = yield* Effect.serviceOption(LinkEmbedder);
    if (Option.isNone(embedder) || texts.size === 0) {
      return;
    }
    const unique = new Map<string, string>();
    for (const text of texts.values()) {
      unique.set(hashOf(text), text);
    }
    const keys = [...unique.keys()];
    const chunks = yield* Effect.forEach(
      Arr.chunksOf(keys, CHUNK),
      (chunk) =>
        embedder.value.embed(chunk.map((key) => unique.get(key) as string)),
      { concurrency: 2 }
    );
    const flat = chunks.flat();
    const byHash = new Map(
      keys.map((key, i) => [key, flat[i] as Float32Array])
    );
    const vectors = new Map<string, Float32Array>();
    for (const [subject, text] of texts) {
      const vector = byHash.get(hashOf(text));
      if (vector) {
        vectors.set(subject, vector);
      }
    }
    return vectors as Vectors;
  }).pipe(
    Effect.catchTag("EmbedError", (error) =>
      Effect.logWarning("link embedding unavailable", error.reason).pipe(
        Effect.as(undefined)
      )
    ),
    Effect.withSpan("LinkEmbedder.embedTexts")
  );
