import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { CaretDownIcon, ListChecksIcon } from "@phosphor-icons/react";
import { conversationTitle, isDirect } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTitledTabs } from "@/components/chat/tabs/conversation/use-conversation-tabs";
import { type TodoList, todoLists } from "@/tasks/new-item/item-draft";

function ListName({
  list,
  withChannel = false,
}: {
  readonly list: TodoList;
  readonly withChannel?: boolean;
}) {
  const directory = useChatDirectory();
  const name = useTitledTabs(list.conversation, directory).find(
    ({ panel }) => panel.kind === "list" && panel.fileId === list.fileId
  )?.label;
  return (
    <>
      <ListChecksIcon className="size-3.5 shrink-0 text-ink-subtle" />
      <span className="truncate font-medium text-ink-menu">{name}</span>
      {withChannel ? (
        <span className="ml-auto shrink-0 pl-2 text-ink-subtle">
          {isDirect(list.conversation) ? "" : "#"}
          {conversationTitle(list.conversation, directory.members)}
        </span>
      ) : null}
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
            <ListName list={entry} withChannel />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
