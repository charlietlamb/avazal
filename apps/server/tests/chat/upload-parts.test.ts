import { expect, test } from "bun:test";
import { Multipart } from "@effect/platform";
import { Effect, Stream } from "effect";
import { readUpload } from "../../src/routes/chat/files/upload-parts";

const BOUNDARY = "----upload-test";
const encoder = new TextEncoder();

const multipartBody = (file: Uint8Array, title: string) => {
  const head = encoder.encode(
    `--${BOUNDARY}\r\nContent-Disposition: form-data; name="title"\r\n\r\n${title}\r\n` +
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="clip.mov"\r\nContent-Type: video/quicktime\r\n\r\n`
  );
  const tail = encoder.encode(`\r\n--${BOUNDARY}--\r\n`);
  const body = new Uint8Array(head.length + file.length + tail.length);
  body.set(head);
  body.set(file, head.length);
  body.set(tail, head.length + file.length);
  return body;
};

const partsOf = (body: Uint8Array, chunkBytes: number) => {
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < body.length; offset += chunkBytes) {
    chunks.push(body.subarray(offset, offset + chunkBytes));
  }
  return Stream.pipeThroughChannel(
    Stream.fromIterable(chunks),
    Multipart.makeChannel({
      "content-type": `multipart/form-data; boundary=${BOUNDARY}`,
    })
  );
};

test("a file split across many chunks comes back byte for byte with its fields", async () => {
  const file = new Uint8Array(3 * 1024 * 1024).map((_, index) => index % 251);
  const upload = await Effect.runPromise(
    readUpload(partsOf(multipartBody(file, "Demo clip"), 64 * 1024))
  );
  expect(upload.name).toBe("clip.mov");
  expect(upload.mimeType).toBe("video/quicktime");
  expect(upload.title).toBe("Demo clip");
  expect(upload.bytes).toEqual(file);
});
