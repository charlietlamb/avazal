import { List } from "@avazal/ui/components/list/list";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useMailActions } from "@/mail/threads/mail-actions";

export function NotSpamAction({ id }: { readonly id: string }) {
  const { act } = useMailActions();
  return (
    <List.Actions
      className="-mr-1.5 h-6 group-data-resting/row:flex"
      data-design="row-actions"
    >
      <button
        className={cn(
          "flex h-6 items-center rounded-item bg-selected px-2 font-medium text-ink text-xs leading-4 outline-none hover:bg-chip",
          FOCUS_RING
        )}
        onClick={() => act(id, "notSpam")}
        type="button"
      >
        Not spam
      </button>
    </List.Actions>
  );
}
