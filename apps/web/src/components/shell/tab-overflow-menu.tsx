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
import { senderName } from "@/mail/addresses";
import { useMailNavigate } from "@/mail/mail-navigation";
import type { ThreadTab } from "@/mail/thread-tabs";
import { useContactPhotos } from "@/mail/use-contact-photos";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { keepOnlyTab } from "@/mail/use-thread-tabs";

export function TabOverflowMenu({
  activeId,
  hidden,
  onClose,
}: {
  readonly activeId: string | null;
  readonly hidden: readonly ThreadTab[];
  readonly onClose: (id: string) => void;
}) {
  const navigate = useMailNavigate();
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
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-sm bg-chip px-2 font-medium text-ink-secondary text-label leading-4 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:text-ink [&_svg]:text-ink-muted"
        data-design="tab-overflow"
      >
        {hidden.length} more
        <ChevronIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={cn("w-60", FLOATING_MENU)}
        data-design="tab-overflow-menu"
      >
        <DropdownMenuGroup>
          <p className={cn(MENU_NOTE, "h-6 font-medium")}>
            {hidden.length} more tabs
          </p>
          {hidden.map((tab) => (
            <DropdownMenuItem
              className={cn(MENU_ITEM, "group/item")}
              key={tab.id}
              onClick={() => navigate({ thread: tab.id })}
            >
              <ContactAvatar
                className="rounded-xs"
                email={tab.fromEmail}
                image={photos.get(tab.fromEmail.toLowerCase()) ?? null}
                name={senderName(tab.from, tab.fromEmail)}
                size="xs"
              />
              <span className="flex-1 truncate" dir="auto">
                {tab.subject || "(no subject)"}
              </span>
              <button
                aria-label={`Close ${tab.subject || "tab"}`}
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
