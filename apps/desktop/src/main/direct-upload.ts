import { FileUploadTarget } from "@avazal/schema/chat/api/write";
import { Schema } from "effect";
import { progressBody } from "./upload-progress";

const CHAT_UPLOAD = /^\/v1\/chat\/workspaces\/[^/]+\/files$/;
const decodeTarget = Schema.decodeUnknownOption(FileUploadTarget);

export const isChatUpload = (method: string, pathname: string) =>
  method === "POST" && CHAT_UPLOAD.test(pathname);

interface DirectUploadInput {
  readonly api: (
    path: string,
    body: string,
    contentType: string
  ) => Promise<Response>;
  readonly body: ArrayBuffer;
  readonly contentType: string | null;
  readonly onProgress: (fraction: number) => void;
  readonly pathname: string;
}

const formOf = (body: ArrayBuffer, contentType: string | null) =>
  new Response(body, {
    headers: { "content-type": contentType ?? "" },
  }).formData();

const sendBytes = (
  url: string,
  bytes: ArrayBuffer,
  mimeType: string,
  onProgress: (fraction: number) => void
) => {
  const init: RequestInit & { readonly duplex: "half" } = {
    method: "POST",
    headers: { "content-type": mimeType },
    body: progressBody(bytes, onProgress),
    duplex: "half",
  };
  return fetch(url, init).catch(() => null);
};

const plainFile = (form: FormData) => {
  const file = form.get("file");
  const extras = form.has("title") || form.has("snippetType");
  return file instanceof File && file.size > 0 && !extras ? file : null;
};

const rejected = (reason: string) =>
  Response.json({ _tag: "ChatRejected", reason }, { status: 400 });

/* Sends the file straight to Slack so the bytes never pass through the API server; null means use the API's own upload. */
export const directUpload = async ({
  api,
  body,
  contentType,
  onProgress,
  pathname,
}: DirectUploadInput): Promise<Response | null> => {
  const form = await formOf(body, contentType).catch(() => null);
  const file = form === null ? null : plainFile(form);
  if (file === null) {
    return null;
  }
  const targetResponse = await api(
    `${pathname}/target`,
    JSON.stringify({ name: file.name, size: file.size }),
    "application/json"
  );
  if (!targetResponse.ok) {
    return null;
  }
  const target = decodeTarget(await targetResponse.json().catch(() => null));
  if (target._tag === "None") {
    return null;
  }
  const mimeType = file.type || "application/octet-stream";
  const sent = await sendBytes(
    target.value.uploadUrl,
    await file.arrayBuffer(),
    mimeType,
    onProgress
  );
  if (sent === null || !sent.ok) {
    return rejected("Slack didn't accept the upload. Try again");
  }
  return Response.json(
    {
      fileId: target.value.fileId,
      name: file.name,
      mimeType,
      size: file.size,
    },
    { status: 201 }
  );
};
