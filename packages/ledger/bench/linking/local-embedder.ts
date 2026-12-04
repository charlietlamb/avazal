import { pipeline } from "@huggingface/transformers";
import { Effect, Layer } from "effect";
import { EmbedError, LinkEmbedder } from "../../src/links/semantic";

const LOCAL_EMBED_MODEL = "Xenova/bge-small-en-v1.5";

export const LocalEmbedderLive = (model = LOCAL_EMBED_MODEL) =>
  Layer.effect(
    LinkEmbedder,
    Effect.tryPromise({
      try: () => pipeline("feature-extraction", model, { dtype: "q8" }),
      catch: (error) => new EmbedError({ reason: String(error) }),
    }).pipe(
      Effect.map((extract) =>
        LinkEmbedder.of({
          model,
          embed: (texts) =>
            Effect.tryPromise({
              try: async () => {
                const output = await extract([...texts], {
                  pooling: "mean",
                  normalize: true,
                });
                const width = output.dims.at(-1) ?? 0;
                const data = output.data as Float32Array;
                return texts.map((_, i) =>
                  data.slice(i * width, (i + 1) * width)
                );
              },
              catch: (error) => new EmbedError({ reason: String(error) }),
            }),
        })
      ),
      Effect.orDie
    )
  );
