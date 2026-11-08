import { afterEach, expect, test } from "bun:test";
import { uploadAttachment } from "@/mail/api/attachments-api";

const realFetch = globalThis.fetch;
const realXhr = globalThis.XMLHttpRequest;

afterEach(() => {
  globalThis.fetch = realFetch;
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    value: realXhr,
  });
});

const presigned = {
  attachment: {
    key: "org/o/att_a1",
    filename: "notes.txt",
    contentType: "text/plain",
    size: 4,
  },
  url: "https://bucket.test/put",
  headers: {},
};

test("an upload removed while presigning never reaches the bucket", async () => {
  let respond: (response: Response) => void = () => undefined;
  globalThis.fetch = (() =>
    new Promise<Response>((resolve) => {
      respond = resolve;
    })) as unknown as typeof fetch;
  let bucketPuts = 0;
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    value: class {
      constructor() {
        bucketPuts += 1;
      }
    },
  });
  const controller = new AbortController();
  const uploading = uploadAttachment(
    { filename: "notes.txt", contentType: "text/plain", size: 4 },
    new Blob(["note"]),
    () => undefined,
    controller.signal
  );
  controller.abort();
  respond(Response.json(presigned));
  const error = await uploading.catch((cause: unknown) => cause);
  expect(error).toBeInstanceOf(DOMException);
  expect((error as DOMException).name).toBe("AbortError");
  expect(bucketPuts).toBe(0);
});
