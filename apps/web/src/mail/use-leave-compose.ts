import { useMailMutation } from "@/mail/use-mail-mutation";
import { useMailRoute } from "@/mail/use-mail-route";
import { useMailUi } from "@/mail/use-mail-ui";

export function useLeaveCompose() {
  const { composing, draftId } = useMailRoute();
  const { editor } = useMailUi();
  const { mutate } = useMailMutation();
  return () => {
    if (!(composing && draftId)) {
      return;
    }
    editor.current?.flush();
    mutate((client) => client.closeCompose(draftId));
  };
}
