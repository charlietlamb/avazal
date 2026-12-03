import { Button } from "@avazal/ui/components/buttons/button";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { Effect, Either } from "effect";
import { downloadReceived } from "@/mail/api/attachments-api";
import type { PlacedAttachment } from "@/mail/reader/attachment-groups";

const DOWNLOAD_CONCURRENCY = 3;

export function DownloadAllButton({
  all,
  messageId,
}: {
  readonly all: readonly PlacedAttachment[];
  readonly messageId: string;
}) {
  const download = useMutation({
    mutationFn: async () => {
      const results = await Effect.runPromise(
        Effect.forEach(
          all,
          ({ attachment, index }) =>
            Effect.tryPromise({
              try: () =>
                downloadReceived({
                  filename: attachment.filename,
                  index,
                  messageId,
                }),
              catch: (error) => error,
            }).pipe(Effect.either),
          { concurrency: DOWNLOAD_CONCURRENCY }
        )
      );
      const firstFailure = results.find(Either.isLeft);
      if (firstFailure !== undefined) {
        throw firstFailure.left;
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
