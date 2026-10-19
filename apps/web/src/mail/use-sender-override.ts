import type { SenderOverride, ThreadDetail } from "@avazal/schema/mail-ai";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { putSenderOverride } from "@/mail/mail-api";
import { MAIL_KEY } from "@/mail/mail-queries";

interface OverrideInput {
  readonly detail: ThreadDetail;
  readonly override: SenderOverride | null;
}

export function useSenderOverride({
  onSkipped,
}: {
  readonly onSkipped: () => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ detail, override }: OverrideInput) =>
      putSenderOverride(detail.sender.email, {
        accountId: detail.thread.accountId,
        override,
      }),
    onSuccess: (_, { override }) => {
      if (override?._tag === "SkipInbox") {
        onSkipped();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: MAIL_KEY }),
  });
  return {
    failed: mutation.isError,
    pending: mutation.isPending,
    setOverride: (detail: ThreadDetail, override: SenderOverride | null) =>
      mutation.mutate({ detail, override }),
  };
}
