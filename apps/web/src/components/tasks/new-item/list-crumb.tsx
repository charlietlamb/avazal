import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { CaretDownIcon } from "@phosphor-icons/react";
import { conversationTitle, isDirect } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { type TodoList, todoLists } from "@/tasks/new-item/item-draft";

function ListName({ list }: { readonly list: TodoList }) {
  const { members } = useChatDirectory();
  return (
    <>
      {isDirect(list.conversation) ? null : (
        <span className="text-ink-subtle">#</span>
      )}
      <span className="truncate font-medium text-ink-menu">
        {conversationTitle(list.conversation, members)}
      </span>
      <span className="shrink-0 text-ink-subtle">{list.label}</span>
    </>
  );
}

export function ListCrumb({
  disabled,
  list,
  onList,
}: {
  readonly disabled: boolean;
  readonly list: TodoList;
  readonly onList: (list: TodoList) => void;
}) {
  const { conversations } = useChatDirectory();
  const lists = todoLists(conversations.values());
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="inset-ring inset-ring-hairline flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-alpha-4 px-1.5 text-xs leading-4 outline-none hover:bg-alpha-8 focus-visible:inset-ring-ink-muted"
        data-design="todo-new-list"
        disabled={disabled || lists.length < 2}
      >
        <ListName list={list} />
        {lists.length < 2 ? null : (
          <CaretDownIcon className="size-2.5 shrink-0 text-ink-subtle" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-64 overflow-y-auto"
      >
        {lists.map((entry) => (
          <DropdownMenuItem
            className="gap-1.5"
            key={`${entry.conversation.id}:${entry.fileId}`}
            onClick={() => onList(entry)}
          >
            <ListName list={entry} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
