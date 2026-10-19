import type { SenderOverride, ThreadRow } from "@avazal/schema/mail-ai";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { putSenderOverride } from "@/mail/mail-api";
import { refreshMail } from "@/mail/mail-queries";

interface OverrideInput {
  readonly override: SenderOverride | null;
  readonly thread: ThreadRow;
}

export function useSenderOverride({
  onSkipped,
}: {
  readonly onSkipped: () => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ thread, override }: OverrideInput) =>
      putSenderOverride(thread.fromEmail, {
        accountId: thread.accountId,
        override,
      }),
    onSuccess: (_, { override }) => {
      if (override?._tag === "SkipInbox") {
        onSkipped();
      }
    },
    onSettled: () => refreshMail(queryClient),
  });
  return {
    failed: mutation.isError,
    pending: mutation.isPending,
    setOverride: (thread: ThreadRow, override: SenderOverride | null) =>
      mutation.mutate({ thread, override }),
  };
}
