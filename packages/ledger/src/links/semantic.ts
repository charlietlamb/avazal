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

export interface Vectors {
  readonly missing: ReadonlySet<string>;
  readonly of: ReadonlyMap<string, Float32Array>;
}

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

const embedChunk = (
  embedder: LinkEmbedderShape,
  chunk: readonly (readonly [string, string])[]
) =>
  embedder.embed(chunk.map(([, text]) => text)).pipe(
    Effect.filterOrFail(
      (vectors) => vectors.length === chunk.length,
      (vectors) =>
        new EmbedError({
          reason: `expected ${chunk.length} vectors, got ${vectors.length}`,
        })
    ),
    Effect.map((vectors) =>
      Arr.zip(
        chunk.map(([hash]) => hash),
        vectors
      )
    )
  );

const vectorsOf = (
  texts: ReadonlyMap<string, string>,
  byHash: ReadonlyMap<string, Float32Array>
): Vectors => {
  const of = new Map<string, Float32Array>();
  const missing = new Set<string>();
  for (const [subject, text] of texts) {
    const vector = byHash.get(hashOf(text));
    if (vector) {
      of.set(subject, vector);
    } else {
      missing.add(subject);
    }
  }
  return { of, missing };
};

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
    const chunks = yield* Effect.forEach(
      Arr.chunksOf([...unique], CHUNK),
      (chunk) => embedChunk(embedder.value, chunk),
      { concurrency: 2 }
    );
    return vectorsOf(texts, new Map(chunks.flat()));
  }).pipe(
    Effect.catchTag("EmbedError", (error) =>
      Effect.logWarning("link embedding unavailable", error.reason).pipe(
        Effect.as(vectorsOf(texts, new Map()))
      )
    ),
    Effect.withSpan("LinkEmbedder.embedTexts")
  );
