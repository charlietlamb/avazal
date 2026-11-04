import { fileJson } from "./files";
import { type FakePostInput, postMessage } from "./messages";
import {
  type FakeFile,
  type FakePreview,
  nextSequence,
  type WorkspaceState,
} from "./workspace-state";

export interface FakeMediaInput {
  readonly bytes: ArrayBuffer;
  readonly channel: string;
  readonly mimeType: string;
  readonly name: string;
  readonly preview?: FakePreview;
  readonly text?: string;
  readonly user: string;
}

export const shareMedia = (
  workspace: WorkspaceState,
  now: number,
  origin: string,
  input: FakeMediaInput
) => {
  const id = `F0MEDIA${String(nextSequence(workspace)).padStart(6, "0")}`;
  const file: FakeFile = {
    id,
    name: input.name,
    title: input.name,
    user: input.user,
    created: Math.floor(now / 1000),
    snippetType: undefined,
    mimeType: input.mimeType,
    bytes: input.bytes,
    shares: new Map(),
    ...(input.preview === undefined ? {} : { preview: input.preview }),
  };
  workspace.files.set(id, file);
  const post: FakePostInput = {
    channel: input.channel,
    user: input.user,
    text: input.text ?? "",
    extra: { upload: true, files: [fileJson(workspace, origin, file)] },
  };
  const posted = postMessage(workspace, now, post);
  file.shares.set(input.channel, [{ ts: posted.ts }]);
  return { id, posted };
};
