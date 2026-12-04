import { pipeline } from "@huggingface/transformers";
import { Array as Arr, Duration, Effect } from "effect";
import { EmbedError } from "../../../../src/links/semantic";
import type { Model, Vectors } from "./shortlist";

const names: Record<Model, string> = {
  small: "Xenova/bge-small-en-v1.5",
  base: "Xenova/bge-base-en-v1.5",
};

const loadEmbedder = (model: Model) =>
  Effect.tryPromise({
    try: () =>
      pipeline("feature-extraction", names[model], {
        device: "cpu",
        dtype: "q8",
      }),
    catch: (error) => new EmbedError({ reason: String(error) }),
  }).pipe(Effect.withSpan("Retrieval.loadEmbedder"));

type Embedder = Effect.Effect.Success<ReturnType<typeof loadEmbedder>>;

const embedCards = (embed: Embedder, texts: readonly string[]) =>
  Effect.forEach(Arr.chunksOf([...new Set(texts)], 16), (chunk) =>
    Effect.tryPromise({
      try: async () => {
        const output = await embed([...chunk], {
          pooling: "cls",
          normalize: true,
        });
        const width = output.dims.at(-1) ?? 0;
        const data = output.data as Float32Array;
        if (width === 0 || data.length !== chunk.length * width) {
          throw new Error("Unexpected embedding shape");
        }
        return chunk.map(
          (text, i) => [text, data.slice(i * width, (i + 1) * width)] as const
        );
      },
      catch: (error) => new EmbedError({ reason: String(error) }),
    })
  ).pipe(
    Effect.map((chunks): Vectors => new Map(chunks.flat())),
    Effect.withSpan("Retrieval.embedCards")
  );

export const indexFor = (model: Model, texts: readonly string[]) =>
  Effect.scoped(
    Effect.gen(function* () {
      const [load, embed] = yield* Effect.acquireRelease(
        loadEmbedder(model),
        (value) =>
          Effect.promise(() => value.dispose()).pipe(Effect.ignoreLogged)
      ).pipe(Effect.timed);
      const [compute, vectors] = yield* embedCards(embed, texts).pipe(
        Effect.timed
      );
      return {
        vectors,
        loadMs: Duration.toMillis(load),
        embedMs: Duration.toMillis(compute),
      };
    })
  );
