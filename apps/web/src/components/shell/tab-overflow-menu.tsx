import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import {
  FLOATING_MENU,
  MENU_ITEM,
  MENU_NOTE,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";
import { ChevronIcon, CloseIcon } from "@/components/mail/nav-icons";
import { ChatTabMark } from "@/components/shell/chat-strip-tab";
import { SECTIONS } from "@/components/shell/section-tab";
import { senderName } from "@/mail/addresses";
import { isChatTab, isSectionTab, type OpenTab } from "@/mail/thread-tabs";
import { useContactPhotos } from "@/mail/use-contact-photos";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { useOpenTab } from "@/mail/use-open-tab";
import { keepOnlyTab } from "@/mail/use-thread-tabs";

const tabTitle = (tab: OpenTab) => {
  if (isSectionTab(tab)) {
    return SECTIONS[tab.id].label;
  }
  return isChatTab(tab) ? tab.title : tab.subject || "(no subject)";
};

function TabMark({
  photos,
  tab,
}: {
  readonly photos: ReadonlyMap<string, string>;
  readonly tab: OpenTab;
}) {
  if (isSectionTab(tab)) {
    return (
      <span className="flex size-4 shrink-0 items-center justify-center text-icon">
        {SECTIONS[tab.id].icon}
      </span>
    );
  }
  if (isChatTab(tab)) {
    return <ChatTabMark tab={tab} />;
  }
  return (
    <ContactAvatar
      className="rounded-xs"
      email={tab.fromEmail}
      image={photos.get(tab.fromEmail.toLowerCase()) ?? null}
      name={senderName(tab.from, tab.fromEmail)}
      size="xs"
    />
  );
}

export function TabOverflowMenu({
  activeId,
  onClose,
  tabs,
}: {
  readonly activeId: string | null;
  readonly onClose: (id: string) => void;
  readonly tabs: readonly OpenTab[];
}) {
  const openTab = useOpenTab();
  const photos = useContactPhotos();
  const open = useMailUiSelect((state) => state.overlay === "tabs");
  const dispatch = useMailUiDispatch();
  return (
    <DropdownMenu
      onOpenChange={(next) =>
        dispatch({ type: "overlay", overlay: next ? "tabs" : "none" })
      }
      open={open}
    >
      <DropdownMenuTrigger
        aria-label="All tabs"
        className="flex size-7 shrink-0 items-center justify-center rounded-sm text-icon outline-none hover:bg-selected hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-selected data-popup-open:text-ink-secondary"
        data-design="tab-overflow"
      >
        <ChevronIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={cn("w-60", FLOATING_MENU)}
        data-design="tab-overflow-menu"
      >
        <DropdownMenuGroup>
          <p className={cn(MENU_NOTE, "h-6 font-medium")}>
            {tabs.length} open tabs
          </p>
          {tabs.map((tab) => (
            <DropdownMenuItem
              className={cn(
                MENU_ITEM,
                "group/item",
                tab.id === activeId && "text-ink"
              )}
              key={tab.id}
              onClick={() => openTab(tab)}
            >
              <TabMark photos={photos} tab={tab} />
              <span className="flex-1 truncate" dir="auto">
                {tabTitle(tab)}
              </span>
              <button
                aria-label={`Close ${tabTitle(tab)}`}
                className="relative hidden size-2.5 shrink-0 items-center justify-center text-ink-faint after:absolute after:-inset-1 hover:text-ink-muted group-data-highlighted/item:flex"
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(tab.id);
                }}
                type="button"
              >
                <CloseIcon className="size-2.5" />
              </button>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className={MENU_SEPARATOR} />
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() => keepOnlyTab(activeId)}
        >
          Close other tabs
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
