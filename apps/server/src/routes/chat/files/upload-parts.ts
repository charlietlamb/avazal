import type { UploadInput } from "@avazal/chat-sync/services/writes/chat-writes";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { Multipart } from "@effect/platform";
import { Chunk, Effect, Stream } from "effect";

interface UploadParts {
  readonly file?: Omit<UploadInput, "title" | "snippetType">;
  readonly snippetType?: string;
  readonly title?: string;
}

const FIELDS = new Set(["title", "snippetType"]);

const joinBytes = (chunks: Chunk.Chunk<Uint8Array>) => {
  const parts = Chunk.toReadonlyArray(chunks);
  const joined = new Uint8Array(
    parts.reduce((size, part) => size + part.byteLength, 0)
  );
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.byteLength;
  }
  return joined;
};

/* Part.contentEffect grows its buffer chunk by chunk and peaks near 20x the file, which killed 1 GB instances on video uploads. */
const fileBytes = (part: Multipart.File) =>
  Effect.map(Stream.runCollect(part.content), joinBytes);
const NO_PARTS: UploadParts = {};

const collectParts = (
  parts: Stream.Stream<Multipart.Part, Multipart.MultipartError>
) =>
  Stream.runFoldEffect(
    parts,
    NO_PARTS,
    (collected, part): Effect.Effect<UploadParts, Multipart.MultipartError> => {
      if (part._tag === "File" && part.key === "file") {
        return Effect.map(fileBytes(part), (bytes) => ({
          ...collected,
          file: {
            bytes,
            name: part.name,
            mimeType: part.contentType || "application/octet-stream",
          },
        }));
      }
      if (part._tag === "Field" && FIELDS.has(part.key) && part.value !== "") {
        return Effect.succeed({ ...collected, [part.key]: part.value });
      }
      return Effect.succeed(collected);
    }
  );

export const readUpload = (
  parts: Stream.Stream<Multipart.Part, Multipart.MultipartError>
) =>
  Effect.gen(function* () {
    const collected = yield* collectParts(parts).pipe(
      Effect.mapError(
        () => new ChatRejected({ reason: "The upload could not be read" })
      )
    );
    if (collected.file === undefined || collected.file.bytes.byteLength === 0) {
      return yield* new ChatRejected({ reason: "Choose a file to upload" });
    }
    const input: UploadInput = {
      ...collected.file,
      ...(collected.title === undefined ? {} : { title: collected.title }),
      ...(collected.snippetType === undefined
        ? {}
        : { snippetType: collected.snippetType }),
    };
    return input;
  });
