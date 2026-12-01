import { Button } from "@avazal/ui/components/buttons/button";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { downloadReceived } from "@/mail/api/attachments-api";
import type { PlacedAttachment } from "@/mail/reader/attachment-groups";

export function DownloadAllButton({
  all,
  messageId,
}: {
  readonly all: readonly PlacedAttachment[];
  readonly messageId: string;
}) {
  const download = useMutation({
    mutationFn: async () => {
      for (const { attachment, index } of all) {
        await downloadReceived({
          filename: attachment.filename,
          index,
          messageId,
        });
      }
    },
  });
  return (
    <Button
      className="px-1 font-medium text-label leading-4.5"
      disabled={download.isPending}
      onClick={() => download.mutate()}
      size="compact-sm"
      variant="quiet"
    >
      <DownloadSimpleIcon className="size-3.5" />
      Download all
    </Button>
  );
}
