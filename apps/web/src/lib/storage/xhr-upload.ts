import { DESKTOP_UPLOAD_ID } from "@avazal/schema/desktop/bridge";
import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import { desktop } from "@/lib/desktop/desktop";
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

/* Electron reports no upload progress for app:// requests, so the desktop proxy counts the bytes it sends on. */
const followDesktopProgress = (
  xhr: XMLHttpRequest,
  onProgress: (fraction: number) => void
) => {
  if (desktop === null) {
    return () => undefined;
  }
  const id = crypto.randomUUID();
  xhr.setRequestHeader(DESKTOP_UPLOAD_ID, id);
  return desktop.on("uploadProgress", (progress) => {
    if (progress.id === id) {
      onProgress(progress.fraction);
    }
  });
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
    const stopDesktopProgress = followDesktopProgress(xhr, onProgress);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      stopDesktopProgress();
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
    xhr.onerror = () => {
      stopDesktopProgress();
      reject(new ApiError(url, 0));
    };
    xhr.onabort = () => {
      stopDesktopProgress();
      reject(new DOMException("aborted", "AbortError"));
    };
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
