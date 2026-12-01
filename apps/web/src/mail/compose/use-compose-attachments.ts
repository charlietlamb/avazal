import type { Attachment } from "@avazal/schema/mail/content/attachment";
import { useMutation } from "@tanstack/react-query";
import { type DragEvent, use, useReducer, useRef, useState } from "react";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { removeAttachment, uploadAttachment } from "@/mail/api/attachments-api";
import { composeProblem } from "@/mail/api/compose-api";
import {
  type AttachmentChip,
  type AttachmentInput,
  admitFiles,
  attachmentChips,
  contentTypeOf,
  isUploading,
  reduceUploads,
  uploadingSizes,
} from "@/mail/compose/compose-attachments";
import { ComposeSeedContext } from "@/mail/compose/compose-seed";

interface Upload {
  readonly file: File;
  readonly id: string;
  readonly signal: AbortSignal;
}

const UPLOAD_FAILED = "Couldn't upload. Remove it and try again.";

const hasFiles = (event: DragEvent) =>
  event.dataTransfer.types.includes("Files");

const isAbort = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

export function useComposeAttachments({
  attached,
  onAttached,
}: {
  readonly attached: readonly AttachmentInput[];
  readonly onAttached: (
    change: (current: readonly AttachmentInput[]) => readonly AttachmentInput[]
  ) => void;
}) {
  const [uploads, dispatch] = useReducer(
    reduceUploads,
    use(ComposeSeedContext).uploads
  );
  const [dragging, setDragging] = useState(false);
  const controllers = useRef(new Map<string, AbortController>());

  const upload = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({ id, file, signal }: Upload): Promise<Attachment> =>
      uploadAttachment(
        {
          filename: file.name,
          contentType: contentTypeOf(file),
          size: file.size,
        },
        file,
        (progress) => dispatch({ type: "progressed", id, progress }),
        signal
      ),
    onSuccess: (attachment, { id }) => {
      controllers.current.delete(id);
      dispatch({ type: "settled", id });
      onAttached((current) => [...current, attachment]);
    },
    onError: (error, { id }) => {
      controllers.current.delete(id);
      if (!isAbort(error)) {
        dispatch({
          type: "failed",
          id,
          message: composeProblem(error) ?? UPLOAD_FAILED,
        });
      }
    },
  });

  const remove = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: removeAttachment,
  });

  const add = (files: readonly File[]) => {
    const queued = admitFiles(files, [
      ...attached.map(({ size }) => size),
      ...uploadingSizes(uploads),
    ]).map(({ file, problem }) => ({
      file,
      problem,
      id: crypto.randomUUID(),
    }));
    dispatch({
      type: "added",
      uploads: queued.map(({ id, file, problem }) => ({
        id,
        filename: file.name,
        size: file.size,
        state:
          problem === null
            ? { _tag: "Uploading", progress: 0 }
            : { _tag: "Failed", message: problem },
      })),
    });
    for (const { id, file, problem } of queued) {
      if (problem === null) {
        const controller = new AbortController();
        controllers.current.set(id, controller);
        upload.mutate({ id, file, signal: controller.signal });
      }
    }
  };

  const dismiss = (chip: AttachmentChip) => {
    if (chip.state._tag === "Ready") {
      onAttached((current) => current.filter(({ key }) => key !== chip.id));
      remove.mutate(chip.id);
      return;
    }
    controllers.current.get(chip.id)?.abort();
    dispatch({ type: "settled", id: chip.id });
  };

  const dropzone = {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (hasFiles(event)) {
        event.preventDefault();
        setDragging(true);
      }
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setDragging(false);
      }
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (hasFiles(event)) {
        event.preventDefault();
        setDragging(false);
        add([...event.dataTransfer.files]);
      }
    },
  };

  return {
    add,
    chips: attachmentChips(attached, uploads),
    dismiss,
    dragging,
    dropzone,
    uploading: isUploading(uploads),
  };
}
