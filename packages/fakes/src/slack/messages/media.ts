import type { FakePreview, WorkspaceState } from "../workspace/workspace-state";
import { createFile, fileJson, fileOf } from "./files";
import { type FakePostInput, postMessage } from "./messages";

export interface FakeMediaInput {
  readonly bytes: ArrayBuffer;
  readonly channel: string;
  readonly mimeType: string;
  readonly name: string;
  readonly preview?: FakePreview;
  readonly text?: string;
  readonly threadTs?: string;
  readonly ts?: string;
  readonly user: string;
}

export interface FakeShareInput {
  readonly channel: string;
  readonly fileId: string;
  readonly text?: string;
  readonly user: string;
}

export const shareFile = (
  workspace: WorkspaceState,
  now: number,
  origin: string,
  input: FakeShareInput
) => {
  const file = fileOf(workspace, input.fileId);
  const mode = workspace.surfaces.lists.has(file.id) ? "list" : "canvas";
  const posted = postMessage(workspace, now, {
    channel: input.channel,
    user: input.user,
    text: input.text ?? "",
    extra: { files: [{ ...fileJson(workspace, origin, file), mode }] },
  });
  file.shares.set(input.channel, [{ ts: posted.ts }]);
  return posted;
};

export const shareMedia = (
  workspace: WorkspaceState,
  now: number,
  origin: string,
  input: FakeMediaInput
) => {
  const file = createFile(workspace, now, {
    prefix: "MEDIA",
    name: input.name,
    user: input.user,
    mimeType: input.mimeType,
    bytes: input.bytes,
    ...(input.preview === undefined ? {} : { preview: input.preview }),
  });
  const post: FakePostInput = {
    channel: input.channel,
    user: input.user,
    text: input.text ?? "",
    ...(input.threadTs === undefined ? {} : { threadTs: input.threadTs }),
    ...(input.ts === undefined ? {} : { ts: input.ts }),
    extra: { upload: true, files: [fileJson(workspace, origin, file)] },
  };
  const posted = postMessage(workspace, now, post);
  file.shares.set(input.channel, [{ ts: posted.ts }]);
  return { id: file.id, posted };
};
