import type { Conversation } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatList } from "@avazal/schema/chat-lists";
import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { plural } from "@avazal/ui/lib/plural";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useListCellMutation } from "@/chat/surfaces-mutations";
import { listQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon } from "@/components/chat/chat-icons";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { CaretDownIcon } from "@/components/chat/surfaces/surface-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { SurfaceNote } from "@/components/chat/surfaces/surface-note";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { ListTable } from "@/components/chat/tabs/list-table";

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

const TOOL = `flex h-6.5 shrink-0 items-center gap-1 rounded-sm px-2.5 font-medium text-ink-muted text-xs outline-none hover:text-ink-secondary ${FOCUS_RING} [&_svg]:size-2.25 [&_svg]:text-icon`;

function ViewMenu({ list }: { readonly list: ChatList }) {
  const { capabilities } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={TOOL}>
        Table
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem>Table</DropdownMenuItem>
        {list.link === null || label === null ? null : (
          <DropdownMenuItem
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
    <div className="flex flex-col">
      <div className="flex h-12 items-center gap-2 px-6">
        <h2 className="truncate font-semibold text-ink text-title">
          {list.title}
        </h2>
        <span className="shrink-0 pl-1 text-ink-subtle text-label tabular-nums">
          {plural(list.items.length, "item")}
        </span>
        <span className="flex-1" />
        <ViewMenu list={list} />
        <ProviderLinkOut className={TOOL} link={list.link} look="quiet">
          Filter ↗
        </ProviderLinkOut>
        <ProviderLinkOut link={list.link}>New item</ProviderLinkOut>
      </div>
      <div className="px-3 pb-3">
        <ListTable list={list} onSave={onSave} />
      </div>
      <div className="px-5">
        <SurfaceNote action={<ProviderLinkOut link={list.link} look="quiet" />}>
          Edit cells here. Board and calendar views, saved filters and item
          comments live in the original list.
        </SurfaceNote>
      </div>
    </div>
  );
}

const tabLabel = (conversation: Conversation, fileId: ExternalId) =>
  conversation.tabs.find((tab) => tab.fileId === fileId)?.label ?? "this list";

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
  if (list.isError && list.data === undefined && enabled) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Icon>
          <InfoIcon />
        </EmptyState.Icon>
        <EmptyState.Title>{`Couldn't load ${tabLabel(conversation, fileId)}`}</EmptyState.Title>
        <EmptyState.Description>
          {rejectionReason(list.error) ??
            "Slack didn't answer in time. Your other tabs still work."}
        </EmptyState.Description>
        <EmptyState.Actions>
          <Button
            onClick={() => list.refetch().catch(() => undefined)}
            size="mail"
            variant="line"
          >
            Try again
          </Button>
        </EmptyState.Actions>
      </EmptyState>
    );
  }
  if (!enabled) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Icon>
          <InfoIcon />
        </EmptyState.Icon>
        <EmptyState.Title>Lists aren't available here</EmptyState.Title>
        <EmptyState.Description>
          This list can't be read from Avazal yet.
        </EmptyState.Description>
        <EmptyState.Actions>
          <SurfaceLinkOut to={conversation.id} />
        </EmptyState.Actions>
      </EmptyState>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-12 [scrollbar-gutter:stable]">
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
