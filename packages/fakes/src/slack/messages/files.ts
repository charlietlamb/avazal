import { SlackError } from "../http/params";
import {
  type FakeFile,
  type FakePreview,
  type JsonObject,
  nextSequence,
  type WorkspaceState,
} from "../workspace/workspace-state";
import { versionedUrl } from "./cdn-faults";
import { previewJson } from "./preview";

const EXTENSION = /\.([a-z0-9]+)$/i;

interface NewFile {
  readonly bytes?: ArrayBuffer;
  readonly mimeType?: string;
  readonly name: string;
  readonly prefix: string;
  readonly preview?: FakePreview;
  readonly snippetType?: string;
  readonly user: string;
}

export const createFile = (
  workspace: WorkspaceState,
  now: number,
  input: NewFile
): FakeFile => {
  const id = `F0${input.prefix}${String(nextSequence(workspace)).padStart(6, "0")}`;
  const file: FakeFile = {
    id,
    name: input.name,
    title: input.name,
    user: input.user,
    created: Math.floor(now / 1000),
    snippetType: input.snippetType,
    mimeType: input.mimeType,
    bytes: input.bytes,
    shares: new Map(),
    ...(input.preview === undefined ? {} : { preview: input.preview }),
  };
  workspace.files.set(id, file);
  return file;
};

export const fileOf = (workspace: WorkspaceState, id: string) => {
  const file = workspace.files.get(id);
  if (file === undefined) {
    throw new SlackError({ code: "file_not_found" });
  }
  return file;
};

export const visibleFileOf = (
  workspace: WorkspaceState,
  id: string,
  userId: string
) => {
  const file = fileOf(workspace, id);
  const visible =
    file.user === userId ||
    file.shares.size === 0 ||
    [...file.shares.keys()].some((channel) => {
      const conversation = workspace.conversations.get(channel);
      return (
        conversation !== undefined &&
        (conversation.kind === "public_channel" ||
          conversation.members.has(userId))
      );
    });
  if (!visible) {
    throw new SlackError({ code: "file_not_found" });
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
  url_private: versionedUrl(`${origin}/files-pri/${file.id}`, file),
  url_private_download: `${origin}/files-pri/${file.id}?download=1`,
  permalink: `https://${workspace.team.domain}.slack.com/files/${file.user}/${file.id}`,
  shares: sharesJson(workspace, file),
  ...previewJson(origin, file),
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

const RANGE = /^bytes=(\d+)-(\d*)$/;

const bodyOf = (workspace: WorkspaceState, id: string, thumb: boolean) => {
  const file = workspace.files.get(id);
  if (thumb) {
    return file?.preview?.thumb;
  }
  return file?.bytes === undefined
    ? undefined
    : {
        bytes: file.bytes,
        mimeType: file.mimeType ?? "application/octet-stream",
      };
};

export const serveFile = (
  workspace: WorkspaceState,
  id: string,
  range: string | null = null,
  thumb = false
) => {
  const body = bodyOf(workspace, id, thumb);
  if (body === undefined) {
    return new Response("not found", { status: 404 });
  }
  const { bytes, mimeType } = body;
  const match = range === null ? null : RANGE.exec(range);
  if (match === null) {
    return new Response(bytes, {
      headers: { "accept-ranges": "bytes", "content-type": mimeType },
    });
  }
  const size = bytes.byteLength;
  const start = Number(match[1]);
  const end = Math.min(size - 1, match[2] ? Number(match[2]) : size - 1);
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      "accept-ranges": "bytes",
      "content-type": mimeType,
      "content-range": `bytes ${start}-${end}/${size}`,
    },
  });
};
