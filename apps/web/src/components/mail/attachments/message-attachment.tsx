import {
  formatSize,
  type ReceivedAttachment,
} from "@avazal/schema/mail/content/attachment";
import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import { SPIN } from "@avazal/ui/lib/utils";
import { FileIcon, SpinnerIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { splitFileName } from "@/lib/storage/file-name";
import { downloadReceived } from "@/mail/api/attachments-api";

export function MessageAttachment({
  attachment,
  index,
  messageId,
}: {
  readonly attachment: ReceivedAttachment;
  readonly index: number;
  readonly messageId: string | null;
}) {
  const download = useMutation({ mutationFn: downloadReceived });
  const { filename, size } = attachment;
  const { stem, extension } = splitFileName(filename);
  return (
    <li className="flex max-w-full">
      <FileChip
        className="h-8 rounded-md ring-[0.5px] ring-tab-edge hover:bg-alpha-8"
        title={filename}
      >
        <FileChip.Body
          className="cursor-pointer gap-2 rounded-md pr-2.5 pl-2 disabled:cursor-default"
          data-design="attachment"
          render={
            <button
              aria-label={`Download ${filename}, ${formatSize(size)}`}
              disabled={messageId === null || download.isPending}
              onClick={() =>
                messageId && download.mutate({ filename, index, messageId })
              }
              type="button"
            />
          }
        >
          <FileChip.Icon
            className="size-4 text-icon"
            render={
              download.isPending ? (
                <SpinnerIcon className={SPIN} />
              ) : (
                <FileIcon />
              )
            }
          />
          <FileChip.Name className="flex text-ink text-label leading-4.5">
            <span className="truncate">{stem}</span>
            <span className="shrink-0">{extension}</span>
          </FileChip.Name>
          <FileChip.Meta className="leading-4">
            {formatSize(size)}
          </FileChip.Meta>
        </FileChip.Body>
      </FileChip>
    </li>
  );
}
