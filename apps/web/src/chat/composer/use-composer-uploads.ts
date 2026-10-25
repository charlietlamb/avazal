import { ChatRejected } from "@avazal/schema/chat-api";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Option, Schema } from "effect";
import type { Dispatch } from "react";
import { useChatWrite } from "@/chat/composer/chat-write";
import type {
  ComposerAction,
  ComposerAttachment,
} from "@/chat/composer/composer-state";
import { MailRequestError } from "@/mail/mail-api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const PASTED_NAME = "Pasted image.png";

const uploadReason = (error: unknown) =>
  error instanceof MailRequestError
    ? Option.match(decodeRejected(error.body), {
        onNone: () => "Upload failed",
        onSome: (rejected) => rejected.reason,
      })
    : "Upload failed";

export function useComposerUploads(
  workspaceId: ChatWorkspaceId,
  dispatch: Dispatch<ComposerAction>
) {
  const { backend } = useChatWrite();
  const start = (attachment: ComposerAttachment) => {
    backend
      .upload(workspaceId, attachment.file, attachment.name, {
        onProgress: (progress) =>
          dispatch({
            type: "upload",
            id: attachment.id,
            upload: { _tag: "Uploading", progress },
          }),
      })
      .then(
        (file) =>
          dispatch({
            type: "upload",
            id: attachment.id,
            upload: { _tag: "Uploaded", file },
          }),
        (error: unknown) =>
          dispatch({
            type: "upload",
            id: attachment.id,
            upload: { _tag: "Failed", reason: uploadReason(error) },
          })
      );
  };
  return {
    attach: (files: readonly File[]) => {
      if (files.length === 0) {
        return;
      }
      const attachments: readonly ComposerAttachment[] = files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        name: file.name || PASTED_NAME,
        size: file.size,
        state: { _tag: "Uploading", progress: 0 },
      }));
      dispatch({ type: "attached", attachments });
      for (const attachment of attachments) {
        start(attachment);
      }
    },
    retry: (attachment: ComposerAttachment) => {
      dispatch({
        type: "upload",
        id: attachment.id,
        upload: { _tag: "Uploading", progress: 0 },
      });
      start(attachment);
    },
    remove: (id: string) => dispatch({ type: "detached", id }),
  };
}
