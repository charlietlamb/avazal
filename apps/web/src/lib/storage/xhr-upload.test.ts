import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import { ApiError } from "@/lib/network/api";
import { xhrUpload } from "@/lib/storage/xhr-upload";

interface ProgressLike {
  readonly lengthComputable: boolean;
  readonly loaded: number;
  readonly total: number;
}

class FakeXhr {
  static last: FakeXhr | null = null;
  readonly headers: Record<string, string> = {};
  readonly upload: { onprogress: ((event: ProgressLike) => void) | null } = {
    onprogress: null,
  };
  method = "";
  url = "";
  sent: unknown = undefined;
  status = 0;
  responseText = "";
  responseHeaders: Record<string, string> = {};
  aborted = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXhr.last = this;
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  getResponseHeader(name: string) {
    return this.responseHeaders[name] ?? null;
  }

  send(body: unknown) {
    this.sent = body;
  }

  abort() {
    this.aborted = true;
    this.onabort?.();
  }

  respond(status: number, text: string, headers: Record<string, string> = {}) {
    this.status = status;
    this.responseText = text;
    this.responseHeaders = headers;
    this.onload?.();
  }
}

const realXhr = globalThis.XMLHttpRequest;

const lastXhr = () => {
  if (FakeXhr.last === null) {
    throw new Error("No request was opened.");
  }
  return FakeXhr.last;
};

beforeEach(() => {
  FakeXhr.last = null;
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    writable: true,
    value: FakeXhr,
  });
});

afterEach(() => {
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    writable: true,
    value: realXhr,
  });
});

describe("xhrUpload", () => {
  test("sends the body with its headers and resolves the parsed reply", async () => {
    const fractions: number[] = [];
    const done = xhrUpload({
      body: "file bytes",
      headers: { "content-type": "text/plain" },
      method: "PUT",
      onProgress: (fraction) => fractions.push(fraction),
      url: "https://bucket.example/key",
    });
    const xhr = lastXhr();
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 });
    xhr.respond(200, '{"id":"F1"}');
    expect(await done).toEqual({ id: "F1" });
    expect(fractions).toEqual([0.25]);
    expect(xhr.method).toBe("PUT");
    expect(xhr.url).toBe("https://bucket.example/key");
    expect(xhr.headers).toEqual({ "content-type": "text/plain" });
    expect(xhr.sent).toBe("file bytes");
  });

  test("a reply that is not JSON resolves to null", async () => {
    const done = xhrUpload({
      body: "file",
      method: "PUT",
      onProgress: () => undefined,
      url: "/bucket",
    });
    lastXhr().respond(204, "");
    expect(await done).toBeNull();
  });

  test("a failed status rejects with an ApiError carrying body and trace id", async () => {
    const done = xhrUpload({
      body: "file",
      method: "POST",
      onProgress: () => undefined,
      url: "/v1/chat/files",
    });
    lastXhr().respond(413, '{"_tag":"TooLarge"}', {
      [TRACE_ID_HEADER]: "trace-1",
    });
    const error = await done.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      body: { _tag: "TooLarge" },
      path: "/v1/chat/files",
      status: 413,
      traceId: "trace-1",
    });
  });

  test("a network failure rejects with status 0", async () => {
    const done = xhrUpload({
      body: "file",
      method: "POST",
      onProgress: () => undefined,
      url: "/v1/chat/files",
    });
    lastXhr().onerror?.();
    expect(await done.catch((caught: unknown) => caught)).toMatchObject({
      path: "/v1/chat/files",
      status: 0,
    });
  });

  test("aborting the signal aborts the request", async () => {
    const controller = new AbortController();
    const done = xhrUpload({
      body: "file",
      method: "PUT",
      onProgress: () => undefined,
      signal: controller.signal,
      url: "/bucket",
    });
    controller.abort();
    const error = await done.catch((caught: unknown) => caught);
    expect(lastXhr().aborted).toBe(true);
    expect(error).toBeInstanceOf(DOMException);
    expect(error).toMatchObject({ name: "AbortError" });
  });
});
