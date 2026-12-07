import { Context, Duration, Effect, Layer, Option } from "effect";
import { type PhotoPrint, photoPrint } from "./photo-print";

export class PhotoReader extends Context.Tag("@avazal/ledger/PhotoReader")<
  PhotoReader,
  { readonly print: (url: string) => Effect.Effect<Option.Option<PhotoPrint>> }
>() {}

const MAX_BYTES = 1_000_000;
const TIMEOUT = Duration.seconds(8);

const download = (url: string) =>
  Effect.tryPromise(async (signal) => {
    const response = await fetch(url, { signal, redirect: "error" });
    const size = Number(response.headers.get("content-length") ?? 0);
    if (!response.ok || size > MAX_BYTES) {
      return;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > MAX_BYTES ? undefined : bytes;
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
