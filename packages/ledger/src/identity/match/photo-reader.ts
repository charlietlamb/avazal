import { Context, Duration, Effect, Layer, Option } from "effect";
import { type PhotoPrint, photoPrint } from "./photo-print";

export class PhotoReader extends Context.Tag("@avazal/ledger/PhotoReader")<
  PhotoReader,
  { readonly print: (url: string) => Effect.Effect<Option.Option<PhotoPrint>> }
>() {}

const MAX_BYTES = 1_000_000;
const TIMEOUT = Duration.seconds(8);

const readCapped = async (body: ReadableStream<Uint8Array>) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > MAX_BYTES) {
      return;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

const download = (url: string) =>
  Effect.tryPromise(async (signal) => {
    const response = await fetch(url, { signal, redirect: "error" });
    const size = Number(response.headers.get("content-length") ?? 0);
    if (!(response.ok && response.body) || size > MAX_BYTES) {
      return;
    }
    return await readCapped(response.body);
  });

export const PhotoReaderLive = Layer.succeed(
  PhotoReader,
  PhotoReader.of({
    print: (url) =>
      download(url).pipe(
        Effect.timeout(TIMEOUT),
        Effect.map((bytes) => Option.fromNullable(bytes && photoPrint(bytes))),
        Effect.orElseSucceed(() => Option.none<PhotoPrint>()),
        Effect.withSpan("PhotoReader.print")
      ),
  })
);
