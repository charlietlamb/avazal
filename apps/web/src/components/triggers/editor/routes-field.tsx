import type { Conversation } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { RouteModeRow } from "@/components/triggers/editor/route-mode-row";
import { RemovablePill } from "@/components/triggers/pills/removable-pill";
import type { ReportRoute, WhenSources } from "@/triggers/trigger-model";
import {
  channelMode,
  ITEM_MODES,
  type ItemMode,
  itemMode,
  itemRoute,
  MESSAGE_OWNER,
  ROUTE_MODES,
  type RouteMode,
  type RouteNames,
  routeKey,
  routeLabel,
  routesAllowed,
  withoutRoute,
  withRoute,
  workspaceRouteAllowed,
} from "@/triggers/trigger-routes";
import { findSource } from "@/triggers/when-values";

const DRAFT_IN_THREAD = { _tag: "Thread", mode: "draft" } as const;

const MODE_LABEL: Readonly<Record<RouteMode, string>> = {
  draft: "Draft",
  post: "Post",
};

const ITEM_LABEL: Readonly<Record<ItemMode, string>> = {
  status: "Status",
  comment: "+ Comment",
};

export function RoutesField({
  channels,
  when,
  lists,
  names,
  onChange,
  routes,
}: {
  readonly channels: readonly Conversation[];
  readonly when: WhenSources;
  readonly lists: readonly CanvasEntry[];
  readonly names: RouteNames;
  readonly onChange: (routes: readonly ReportRoute[]) => void;
  readonly routes: readonly ReportRoute[];
}) {
  const add = (route: ReportRoute) => onChange(withRoute(routes, route));
  return (
    <span className="flex min-w-0 flex-col gap-2">
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        {routesAllowed(when, routes).map((route) => {
          const label = routeLabel(route, names);
          return (
            <RemovablePill
              key={routeKey(route)}
              label={label}
              onRemove={() => onChange(withoutRoute(routes, route))}
            >
              {label}
            </RemovablePill>
          );
        })}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger className="ml-0.5 text-ink-muted text-label leading-4.5 outline-none hover:text-ink focus-visible:text-ink">
            + route
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-70">
            {workspaceRouteAllowed(when, DRAFT_IN_THREAD) ? (
              <DropdownMenuItem onClick={() => add(DRAFT_IN_THREAD)}>
                <span className="truncate">Drafts in the thread</span>
                <span className={MENU_HINT}>Message rules only</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={() => add(MESSAGE_OWNER)}>
              <span className="truncate">{names.owner.pick}</span>
              <span className={MENU_HINT}>Slack DM from Avazal</span>
            </DropdownMenuItem>
            <div className="flex max-h-64 flex-col overflow-y-auto">
              {channels.map((channel) => (
                <RouteModeRow
                  key={channel.id}
                  labels={MODE_LABEL}
                  mode={channelMode(routes, channel.id)}
                  modes={ROUTE_MODES}
                  name={`#${names.channel(channel.id)}`}
                  onPick={(mode) =>
                    add({ _tag: "Channel", conversationId: channel.id, mode })
                  }
                />
              ))}
            </div>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Add to a list…</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 w-52 overflow-y-auto">
                {lists.length === 0 ? (
                  <p className={MENU_NOTE}>No lists in your channels.</p>
                ) : (
                  lists.map((list) => (
                    <DropdownMenuItem
                      key={list.fileId}
                      onClick={() =>
                        add({
                          _tag: "List",
                          conversationId: list.conversationId,
                          listId: list.fileId,
                        })
                      }
                    >
                      {names.list(list.fileId)}
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {findSource(when, "Message") === undefined ? null : (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  Update the matched item…
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-80 w-80 overflow-y-auto">
                  {lists.length === 0 ? (
                    <p className={MENU_NOTE}>No lists in your channels.</p>
                  ) : (
                    lists.map((list) => (
                      <RouteModeRow
                        key={list.fileId}
                        labels={ITEM_LABEL}
                        mode={itemMode(routes, list.fileId)}
                        modes={ITEM_MODES}
                        name={names.list(list.fileId)}
                        onPick={(mode) => add(itemRoute(list, mode))}
                      />
                    ))
                  )}
                  <DropdownMenuSeparator />
                  <p className={MENU_NOTE}>
                    Changes only the open item a message is about.
                  </p>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <DropdownMenuSeparator />
            <p className={MENU_NOTE}>
              Draft waits for you to send. Post sends straight away.
            </p>
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
      <span className="text-ink-faint text-xs leading-4">
        You’re told when it needs you, finishes or fails.
      </span>
    </span>
  );
}
