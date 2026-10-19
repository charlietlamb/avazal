import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { useMailNavigate } from "@/mail/mail-navigation";
import { threadPosition } from "@/mail/thread-navigation";

export function useMailShortcuts({
  threads,
  threadId,
}: {
  readonly threads: readonly { readonly id: string }[];
  readonly threadId: string | null;
}) {
  const navigate = useMailNavigate();
  const { next, previous } = threadPosition(threads, threadId);

  useShortcut("j", {
    disabled: next === null,
    onTrigger: () => navigate({ thread: next ?? undefined }),
  });
  useShortcut("k", {
    disabled: previous === null,
    onTrigger: () => navigate({ thread: previous ?? undefined }),
  });
}
