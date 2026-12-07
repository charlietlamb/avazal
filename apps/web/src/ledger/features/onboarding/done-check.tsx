import { cn } from "@avazal/ui/lib/utils";
import { Icon } from "@/ledger/components/icon/icon";

const checkPath = (strokeWidth: string) => ({
  body: (
    <path
      d="m3 8.5 3.25 3.25L13 4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
    />
  ),
});

const doneGlyph = checkPath("1.75");

const badgeGlyph = checkPath("2.5");

export function DoneCheck({ className }: { readonly className?: string }) {
  return (
    <Icon className={cn("text-ink", className)} glyph={doneGlyph} size={14} />
  );
}

export function DoneBadge() {
  return (
    <span className="absolute -right-1.25 -bottom-1.25 flex size-3 items-center justify-center rounded-sm bg-ink text-menu ring-2 ring-menu">
      <Icon glyph={badgeGlyph} size={8} />
    </span>
  );
}
