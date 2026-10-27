import type { ChatCapabilities } from "@avazal/schema/chat";
import type { ChatProviderId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment, type KeyboardEvent, type ReactNode } from "react";
import { conversationWithId, isChannel } from "@/chat/chat-directory";
import type { MessageActions } from "@/chat/message-mutations";
import type { MessageTarget, MessageUiStore } from "@/chat/message-ui-store";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CopyIcon,
  LinkIcon,
  MoreIcon,
  PencilIcon,
  PinIcon,
  ReminderIcon,
  TrashIcon,
  UnreadIcon,
} from "@/components/chat/chat-icons";
import { setOverlay } from "@/components/chat/message-actions-context";
import {
  MESSAGE_MENU_ICON,
  MESSAGE_MENU_NOTE,
  MESSAGE_MENU_ROW,
} from "@/components/chat/message-menu-row";
import { MessageRemindSubmenu } from "@/components/chat/message-remind-submenu";
import { ProviderMark } from "@/components/chat/provider-mark";

type MenuAction =
  | "unread"
  | "remind"
  | "link"
  | "text"
  | "pin"
  | "open"
  | "edit"
  | "delete";

type MenuTrail =
  | { readonly kind: "kbd"; readonly text: string }
  | { readonly kind: "note"; readonly text: string }
  | null;

interface MenuEntry {
  readonly action: MenuAction;
  readonly danger: boolean;
  readonly icon: ReactNode;
  readonly key: string | null;
  readonly label: string;
  readonly trail: MenuTrail;
}

const entry = (
  action: MenuAction,
  label: string,
  icon: ReactNode,
  key: string | null,
  trail: MenuTrail = key === null
    ? null
    : { kind: "kbd", text: key.toUpperCase() }
): MenuEntry => ({
  action,
  danger: action === "delete",
  icon,
  key,
  label,
  trail,
});

export const isOwnMessage = (message: ChatMessage, me: ExternalId | null) =>
  me !== null &&
  message.author._tag === "Member" &&
  message.author.memberId === me &&
  message.kind !== "system";

const pinLabel = (message: ChatMessage, channel: boolean) => {
  if (message.pinned) {
    return channel ? "Unpin from channel" : "Unpin from conversation";
  }
  return channel ? "Pin to channel" : "Pin to conversation";
};

const menuGroups = (
  message: ChatMessage,
  {
    capabilities,
    channel,
    own,
    provider,
  }: {
    readonly capabilities: ChatCapabilities | null;
    readonly channel: boolean;
    readonly own: boolean;
    readonly provider: ChatProviderId | null;
  }
): readonly (readonly MenuEntry[])[] => {
  const linkOut = capabilities?.linkOut ?? null;
  const groups: readonly (readonly MenuEntry[])[] = [
    [
      entry("unread", "Mark unread", <UnreadIcon />, "u"),
      entry("remind", "Remind me", <ReminderIcon />, null),
      entry("link", "Copy link", <LinkIcon />, "l"),
      ...(message.content.blocks.length > 0
        ? [entry("text", "Copy text", <CopyIcon />, null)]
        : []),
      ...(capabilities?.pins
        ? [entry("pin", pinLabel(message, channel), <PinIcon />, "p")]
        : []),
    ],
    linkOut === null
      ? []
      : [
          entry(
            "open",
            `Open in ${linkOut.label}`,
            provider === null ? null : <ProviderMark provider={provider} />,
            null,
            { kind: "note", text: "↗" }
          ),
        ],
    own
      ? [
          entry("edit", "Edit message", <PencilIcon />, "e"),
          entry("delete", "Delete message", <TrashIcon />, "backspace", {
            kind: "kbd",
            text: "⌫",
          }),
        ]
      : [],
  ];
  return groups.filter((group) => group.length > 0);
};

function Trail({ trail }: { readonly trail: MenuTrail }) {
  if (trail === null) {
    return null;
  }
  return trail.kind === "kbd" ? (
    <DropdownMenuShortcut>{trail.text}</DropdownMenuShortcut>
  ) : (
    <span className={MESSAGE_MENU_NOTE}>{trail.text}</span>
  );
}

export function MessageMenu({
  actions,
  open,
  store,
  target,
  triggerClassName,
}: {
  readonly actions: MessageActions;
  readonly open: boolean;
  readonly store: MessageUiStore;
  readonly target: MessageTarget;
  readonly triggerClassName: string;
}) {
  const { capabilities, conversations, me, provider } = useChatDirectory();
  const { message } = target;
  const groups = menuGroups(message, {
    capabilities,
    channel: isChannel(
      conversationWithId(conversations, message.conversationId)
    ),
    own: isOwnMessage(message, me),
    provider,
  });
  const run = (action: MenuAction) => {
    setOverlay(store, target, "menu", false);
    switch (action) {
      case "unread":
        actions.markUnread(message);
        return;
      case "remind":
        return;
      case "link":
        actions.copyLink(message);
        return;
      case "text":
        actions.copyText(message);
        return;
      case "pin":
        actions.pin(message, !message.pinned);
        return;
      case "open":
        actions.openInProvider(message);
        return;
      case "edit":
        store.set({ active: null, editing: target });
        return;
      default:
        setOverlay(store, target, "delete", true);
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const match = groups
      .flat()
      .find((item) => item.key === event.key.toLowerCase());
    if (match !== undefined && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      event.stopPropagation();
      run(match.action);
    }
  };
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => setOverlay(store, target, "menu", next)}
      open={open}
    >
      <DropdownMenuTrigger
        aria-label="More actions"
        className={triggerClassName}
      >
        <MoreIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-65 p-1"
        onKeyDown={onKeyDown}
      >
        {groups.map((group, index) => (
          <Fragment key={group[0]?.action}>
            {index === 0 ? null : <DropdownMenuSeparator />}
            {group.map((item) =>
              item.action === "remind" ? (
                <MessageRemindSubmenu
                  key={item.action}
                  message={message}
                  onDone={() => setOverlay(store, target, "menu", false)}
                />
              ) : (
                <DropdownMenuItem
                  className={cn(
                    MENU_ITEM,
                    MESSAGE_MENU_ROW,
                    item.danger &&
                      "text-destructive data-highlighted:text-destructive"
                  )}
                  key={item.action}
                  onClick={() => run(item.action)}
                >
                  <span
                    className={cn(
                      MESSAGE_MENU_ICON,
                      item.danger && "text-destructive"
                    )}
                  >
                    {item.icon}
                  </span>
                  <span className="flex-1">{item.label}</span>
                  <Trail trail={item.trail} />
                </DropdownMenuItem>
              )
            )}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
