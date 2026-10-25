import { SlackError } from "./params";
import type { FakeFile, JsonObject, WorkspaceState } from "./workspace-state";

const EXTENSION = /\.([a-z0-9]+)$/i;

export const fileOf = (workspace: WorkspaceState, id: string) => {
  const file = workspace.files.get(id);
  if (file === undefined) {
    throw new SlackError("file_not_found");
  }
  return file;
};

const sharesJson = (workspace: WorkspaceState, file: FakeFile) => {
  const visibility = (kind: "public" | "private") =>
    Object.fromEntries(
      [...file.shares].filter(([channel]) => {
        const isPublic =
          workspace.conversations.get(channel)?.kind === "public_channel";
        return kind === "public" ? isPublic : !isPublic;
      })
    );
  return { public: visibility("public"), private: visibility("private") };
};

export const fileJson = (
  workspace: WorkspaceState,
  origin: string,
  file: FakeFile
): JsonObject => ({
  id: file.id,
  created: file.created,
  name: file.name,
  title: file.title,
  mimetype: file.mimeType ?? "application/octet-stream",
  filetype: file.snippetType ?? EXTENSION.exec(file.name)?.[1] ?? "binary",
  mode: file.snippetType === undefined ? "hosted" : "snippet",
  size: file.bytes?.byteLength ?? 0,
  user: file.user,
  url_private: `${origin}/files-pri/${file.id}`,
  url_private_download: `${origin}/files-pri/${file.id}?download=1`,
  permalink: `https://${workspace.team.domain}.slack.com/files/${file.user}/${file.id}`,
  shares: sharesJson(workspace, file),
});

export const receiveUpload = async (
  workspace: WorkspaceState,
  id: string,
  request: Request
) => {
  const file = workspace.files.get(id);
  if (file === undefined || request.method !== "POST") {
    return new Response("not found", { status: 404 });
  }
  file.bytes = await request.arrayBuffer();
  file.mimeType = request.headers.get("content-type") ?? undefined;
  return new Response(`OK - ${file.bytes.byteLength}`);
};

export const serveFile = (workspace: WorkspaceState, id: string) => {
  const file = workspace.files.get(id);
  return file?.bytes === undefined
    ? new Response("not found", { status: 404 })
    : new Response(file.bytes, {
        headers: {
          "content-type": file.mimeType ?? "application/octet-stream",
        },
      });
};
