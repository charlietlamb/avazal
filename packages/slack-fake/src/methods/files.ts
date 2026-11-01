import { fileJson, fileOf, visibleFileOf } from "../files";
import { postMessage } from "../messages";
import { jsonParam, requiredParam, SlackError, textParam } from "../params";
import { joinedConversation, nextSequence } from "../workspace-state";
import { type MethodFamily, userMethod } from "./method";
import { blocksParam } from "./writes";

interface CompletedFile {
  readonly id: string;
  readonly title?: string;
}

const isCompletedFile = (value: unknown): value is CompletedFile =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string";

export const filesMethods: MethodFamily = {
  "files.getUploadURLExternal": userMethod(
    ({ state, params, now, url }, caller) => {
      const name = requiredParam(params, "filename");
      const length = Number(requiredParam(params, "length"));
      if (!Number.isInteger(length) || length <= 0) {
        throw new SlackError("invalid_arguments");
      }
      const id = `F0FAKE${String(nextSequence(state.workspace)).padStart(6, "0")}`;
      state.workspace.files.set(id, {
        id,
        name,
        title: name,
        user: caller.userId,
        created: Math.floor(now / 1000),
        snippetType: textParam(params, "snippet_type"),
        mimeType: undefined,
        bytes: undefined,
        shares: new Map(),
      });
      return { upload_url: `${url.origin}/upload/${id}`, file_id: id };
    }
  ),
  "files.completeUploadExternal": userMethod(
    ({ state, params, now, url, emit }, caller) => {
      const listed = jsonParam(params, "files");
      if (!(Array.isArray(listed) && listed.every(isCompletedFile))) {
        throw new SlackError("invalid_arguments");
      }
      const files = listed.map((entry) => {
        const file = fileOf(state.workspace, entry.id);
        if (file.user !== caller.userId || file.bytes === undefined) {
          throw new SlackError("file_not_found");
        }
        if (entry.title !== undefined) {
          file.title = entry.title;
        }
        return file;
      });
      const channel = textParam(params, "channel_id");
      if (channel !== undefined) {
        const conversation = joinedConversation(
          state.workspace,
          channel,
          caller.userId
        );
        const threadTs = textParam(params, "thread_ts");
        const posted = postMessage(state.workspace, now, {
          channel: conversation.id,
          user: caller.userId,
          text: textParam(params, "initial_comment") ?? "",
          blocks: blocksParam(params) ?? [],
          ...(threadTs === undefined ? {} : { threadTs }),
          extra: {
            upload: true,
            files: files.map((file) =>
              fileJson(state.workspace, url.origin, file)
            ),
          },
        });
        for (const file of files) {
          file.shares.set(conversation.id, [
            ...(file.shares.get(conversation.id) ?? []),
            threadTs === undefined
              ? { ts: posted.ts }
              : { ts: posted.ts, thread_ts: threadTs },
          ]);
        }
        emit(posted.emitted);
      }
      return {
        files: files.map((file) => ({ id: file.id, title: file.title })),
      };
    }
  ),
  "files.info": userMethod(({ state, params, url }, caller) => ({
    file: fileJson(
      state.workspace,
      url.origin,
      visibleFileOf(
        state.workspace,
        requiredParam(params, "file"),
        caller.userId
      )
    ),
  })),
};
