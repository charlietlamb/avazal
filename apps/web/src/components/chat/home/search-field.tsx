import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";

type SearchFieldVariant = "header" | "inline";

const FRAME: Readonly<Record<SearchFieldVariant, string>> = {
  header: "h-12 w-full gap-2.5 border-border border-b px-6",
  inline:
    "h-7.5 w-70 gap-2 rounded-control bg-alpha-4 px-2.5 ring-1 ring-ring-line ring-inset focus-within:ring-edge has-[kbd]:pr-1.5",
};

const ICON: Readonly<Record<SearchFieldVariant, string>> = {
  header: "size-3.75",
  inline: "size-3.25",
};

const INPUT: Readonly<Record<SearchFieldVariant, string>> = {
  header: "text-title leading-5",
  inline: "text-label leading-4",
};

export function SearchField({
  className,
  onValue,
  placeholder,
  trailing,
  variant = "inline",
  ...props
}: Omit<ComponentProps<"input">, "onChange" | "placeholder"> & {
  readonly onValue: (value: string) => void;
  readonly placeholder: string;
  readonly trailing?: ReactNode;
  readonly variant?: SearchFieldVariant;
}) {
  return (
    <label
      className={cn("flex shrink-0 items-center", FRAME[variant], className)}
    >
      <SearchIcon className={cn("shrink-0 text-icon", ICON[variant])} />
      <input
        aria-label={placeholder}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-subtle",
          INPUT[variant]
        )}
        onChange={(event) => onValue(event.target.value)}
        placeholder={placeholder}
        type="search"
        {...props}
      />
      {trailing}
    </label>
  );
}
