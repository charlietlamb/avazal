import type { ConversationId } from "@avazal/schema/chat/ids";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { useRouter } from "@tanstack/react-router";
import { conversationSearch } from "@/chat/view/use-chat-navigate";
import { OpenElsewhereItems } from "@/panes/open-elsewhere";

export function ConversationOpenItems({
  conversationId,
}: {
  readonly conversationId: ConversationId;
}) {
  const router = useRouter();
  const { href } = router.buildLocation({
    to: ".",
    search: conversationSearch(conversationId),
  } as Parameters<typeof router.buildLocation>[0]);
  return (
    <>
      <OpenElsewhereItems href={href} />
      <DropdownMenuSeparator />
    </>
  );
}
