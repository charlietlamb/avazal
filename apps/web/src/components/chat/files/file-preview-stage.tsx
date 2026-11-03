import type { FileEntry } from "@avazal/schema/chat-surfaces";
import {
  fileTitle,
  isImageFile,
  isPdfFile,
  isVideoFile,
} from "@/chat/file-kinds";
import { NoPreview } from "@/components/chat/files/no-preview";
import { isTextFile } from "@/components/chat/files/text-file";
import { TextPreview } from "@/components/chat/files/text-preview";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";

export function Stage({ entry }: { readonly entry: FileEntry }) {
  const href = useFileHref()(entry.file, "full");
  if (isImageFile(entry.file)) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-10 pt-8 pb-10">
        <FileImage
          className="rounded-sm"
          file={entry.file}
          fit="contain"
          variant="full"
        />
      </div>
    );
  }
  if (isVideoFile(entry.file) && href !== null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-10 pt-8 pb-10">
        <video
          aria-label={fileTitle(entry.file)}
          className="max-h-full max-w-full rounded-sm"
          controls
          playsInline
          preload="metadata"
          src={href}
        >
          <track kind="captions" />
        </video>
      </div>
    );
  }
  if (isPdfFile(entry.file) && href !== null) {
    return (
      <object
        aria-label={fileTitle(entry.file)}
        className="flex min-h-0 w-full flex-1 flex-col"
        data={`${href}#view=FitH`}
        type="application/pdf"
      >
        <NoPreview entry={entry} failed />
      </object>
    );
  }
  if (isTextFile(entry)) {
    return <TextPreview entry={entry} />;
  }
  return <NoPreview entry={entry} />;
}
