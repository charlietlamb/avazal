import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import { ApiError } from "@/lib/network/api";

interface XhrUploadInput {
  readonly body: XMLHttpRequestBodyInit;
  readonly headers?: Readonly<Record<string, string>>;
  readonly method: "POST" | "PUT";
  readonly onProgress: (fraction: number) => void;
  readonly signal?: AbortSignal;
  readonly url: string;
}

const parseBody = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const xhrUpload = ({
  body,
  headers = {},
  method,
  onProgress,
  signal,
  url,
}: XhrUploadInput) =>
  new Promise<unknown>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      const parsed = parseBody(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed);
        return;
      }
      reject(
        new ApiError(
          url,
          xhr.status,
          parsed,
          xhr.getResponseHeader(TRACE_ID_HEADER)
        )
      );
    };
    xhr.onerror = () => reject(new ApiError(url, 0));
    xhr.onabort = () => reject(new DOMException("aborted", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
