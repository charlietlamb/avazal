import { Effect, Layer } from "effect";
import { LinkEmbedder } from "../../../src/links/semantic";
import { LocalEmbedderLive } from "../local-embedder";

export const memoEmbedder = Layer.effect(
  LinkEmbedder,
  Effect.gen(function* () {
    const inner = yield* LinkEmbedder;
    const memo = new Map<string, Float32Array>();
    return LinkEmbedder.of({
      model: inner.model,
      embed: (texts) =>
        Effect.gen(function* () {
          const missing = [...new Set(texts.filter((text) => !memo.has(text)))];
          if (missing.length) {
            const vectors = yield* inner.embed(missing);
            missing.forEach((text, i) => {
              const vector = vectors[i];
              if (vector) {
                memo.set(text, vector);
              }
            });
          }
          return texts.map((text) => memo.get(text) ?? new Float32Array());
        }),
    });
  })
).pipe(Layer.provide(LocalEmbedderLive()));
