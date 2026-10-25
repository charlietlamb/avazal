import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type PreferencesPage, preferencesSearch } from "@/chat/chat-view";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

const PAGES: readonly {
  readonly label: string;
  readonly page: PreferencesPage;
}[] = [
  { page: "notifications", label: "Notifications" },
  { page: "appearance", label: "Appearance" },
];

const LINK_OUTS = [
  "Audio & video",
  "Connected accounts",
  "Privacy & visibility",
] as const;

const ITEM =
  "flex h-7.5 shrink-0 items-center gap-1.5 rounded-md px-2.5 font-medium text-label leading-4";

export function PreferencesNav({ page }: { readonly page: PreferencesPage }) {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  const linkOut = capabilities?.linkOut ?? null;
  return (
    <nav
      aria-label="Preferences"
      className="flex w-55 shrink-0 flex-col gap-px border-border border-r px-2 py-2.5"
    >
      {PAGES.map((item) => (
        <Link
          aria-current={item.page === page ? "page" : undefined}
          className={cn(
            ITEM,
            "outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
            item.page === page
              ? "bg-selected text-ink"
              : "text-ink-muted hover:bg-alpha-4 hover:text-ink"
          )}
          key={item.page}
          search={preferencesSearch(item.page)}
          to="."
        >
          {item.label}
        </Link>
      ))}
      {linkOut === null
        ? null
        : LINK_OUTS.map((label) => (
            <button
              className={cn(
                ITEM,
                "text-ink-muted outline-none hover:bg-alpha-4 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-2.25 [&_svg]:text-ink-subtle"
              )}
              key={label}
              onClick={() => open("workspace")}
              title={`Change in ${linkOut.label}`}
              type="button"
            >
              {label}
              <ArrowOutIcon />
            </button>
          ))}
    </nav>
  );
}
