import { cn } from "@avazal/ui/lib/utils";

const TOP_BARS = ["w-21", "w-16", "w-24"] as const;
const CHANNEL_BARS = ["w-17.5", "w-23", "w-14.5", "w-20"] as const;

function PlaceholderRow({ bar }: { readonly bar: string }) {
  return (
    <div className="flex h-6.5 shrink-0 items-center gap-2.5 px-2">
      <span className="size-3.5 shrink-0 rounded-tile bg-alpha-4" />
      <span className={cn("h-2 shrink-0 rounded-tile bg-alpha-4", bar)} />
    </div>
  );
}

export function SidebarPlaceholder() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-0.5 px-2.5 pt-3"
      data-design="sidebar-placeholder"
    >
      {TOP_BARS.map((bar) => (
        <PlaceholderRow bar={bar} key={bar} />
      ))}
      <p className="px-2 pt-3 pb-1 font-medium text-ink-ghost text-xs leading-4">
        Channels
      </p>
      {CHANNEL_BARS.map((bar) => (
        <PlaceholderRow bar={bar} key={bar} />
      ))}
    </div>
  );
}
