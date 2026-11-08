import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { useMutation } from "@tanstack/react-query";
import { forwardMessage } from "@/mail/api/compose-api";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import { useMailUiDispatch } from "@/mail/state/use-mail-ui";

export function useForwardMessage() {
  const navigate = useMailNavigate();
  const dispatch = useMailUiDispatch();
  const forward = useMutation({
    mutationFn: forwardMessage,
    onSuccess: (prefill) => {
      dispatch({ type: "composeStarted", prefill });
      navigate({ compose: "new" });
    },
  });
  return (detail: ThreadDetail | null) => {
    const latest = detail?.messages.findLast(
      (message) => !message.id.startsWith("pending:")
    );
    if (latest && !forward.isPending) {
      forward.mutate(latest.id);
    }
  };
}
