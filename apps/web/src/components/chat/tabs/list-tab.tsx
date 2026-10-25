import type { Conversation } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatList } from "@avazal/schema/chat-lists";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useListCellMutation } from "@/chat/surfaces-mutations";
import { listQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { CaretDownIcon } from "@/components/chat/surfaces/surface-icons";
import { SurfaceNote } from "@/components/chat/surfaces/surface-note";
import { SurfaceOff } from "@/components/chat/surfaces/surface-off";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { ListTable } from "@/components/chat/tabs/list-table";
import { FLOATING_MENU, MENU_ITEM } from "@/components/mail/floating-menu";

const PLACEHOLDER_ITEMS = 4;

const PLACEHOLDER: ChatList = {
  fileId: ExternalId.make("placeholder"),
  title: "Placeholder list",
  columns: [
    {
      id: "item",
      name: "Item",
      kind: "text",
      primary: true,
      editable: false,
      options: [],
    },
  ],
  items: Array.from({ length: PLACEHOLDER_ITEMS }, (_, index) => ({
    id: ExternalId.make(`placeholder-${index}`),
    cells: { item: { _tag: "Text", text: "Placeholder item title" } },
  })),
  members: [],
  link: null,
};

const TOOL =
  "flex h-6.5 shrink-0 items-center gap-1 rounded-sm px-2.5 font-medium text-ink-muted text-xs outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-2.25 [&_svg]:text-icon";

function ViewMenu({ list }: { readonly list: ChatList }) {
  const { capabilities } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={TOOL}>
        Table
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(FLOATING_MENU, "w-52")}>
        <DropdownMenuItem className={MENU_ITEM}>Table</DropdownMenuItem>
        {list.link === null || label === null ? null : (
          <DropdownMenuItem
            className={MENU_ITEM}
            render={(props) => (
              <a
                {...props}
                href={list.link?.webUrl}
                rel="noreferrer"
                target="_blank"
              >
                {props.children}
              </a>
            )}
          >
            Board and calendar in {label} ↗
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ListBody({
  list,
  onSave,
}: {
  readonly list: ChatList;
  readonly onSave: Parameters<typeof ListTable>[0]["onSave"];
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="truncate font-semibold text-ink text-title">
          {list.title}
        </h2>
        <span className="shrink-0 pl-1 text-ink-subtle text-xs tabular-nums">
          {list.items.length === 1 ? "1 item" : `${list.items.length} items`}
        </span>
        <span className="flex-1" />
        <ViewMenu list={list} />
        <ProviderLinkOut className={TOOL} link={list.link} look="quiet">
          Filter ↗
        </ProviderLinkOut>
        <ProviderLinkOut link={list.link}>New item</ProviderLinkOut>
      </div>
      <ListTable list={list} onSave={onSave} />
      <SurfaceNote action={<ProviderLinkOut link={list.link} look="quiet" />}>
        Edit cells here. Board and calendar views, saved filters and item
        comments live in the original list.
      </SurfaceNote>
    </div>
  );
}

export function ListTab({
  conversation,
  fileId,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const enabled = capabilities?.lists === true;
  const list = useQuery({
    ...listQuery(backend, workspaceId, conversation.id, fileId),
    enabled,
  });
  const save = useListCellMutation(
    workspaceId,
    conversation.id,
    fileId,
    capabilities?.linkOut?.label ?? "The chat service"
  );
  if (!enabled || (list.isError && list.data === undefined)) {
    return (
      <SurfaceOff
        link={null}
        reason={
          rejectionReason(list.error) ??
          "This list can't be read from Avazal yet."
        }
        title="Lists aren't available here"
        to={conversation.id}
      />
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4 pb-12 [scrollbar-gutter:stable]">
      <WithMembers members={list.data?.members ?? []}>
        <SkeletonScope loading={list.data === undefined}>
          <ListBody
            list={list.data ?? PLACEHOLDER}
            onSave={(itemId, columnId, cell) =>
              save({ itemId, columnId, cell })
            }
          />
        </SkeletonScope>
      </WithMembers>
    </div>
  );
}
