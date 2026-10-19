import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";
import { DayPicker } from "react-day-picker";

const NAV_BUTTON =
  "inline-flex size-7 cursor-pointer items-center justify-center rounded-sm text-icon transition-colors hover:bg-selected hover:text-ink-secondary disabled:pointer-events-none disabled:opacity-40";

export function Calendar({
  className,
  classNames,
  ...props
}: ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      className={cn("text-[13px] text-ink", className)}
      classNames={{
        months: "relative flex flex-col",
        month: "flex flex-col gap-2",
        month_caption: "flex h-7 items-center px-1.5 font-medium text-ink",
        nav: "absolute top-0 right-0 flex items-center gap-0.5",
        button_previous: NAV_BUTTON,
        button_next: NAV_BUTTON,
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday:
          "flex size-8 items-center justify-center font-normal text-ink-faint text-xs",
        week: "mt-0.5 flex",
        day: "size-8 p-0 text-center",
        day_button:
          "inline-flex size-8 cursor-pointer items-center justify-center rounded-sm tabular-nums transition-colors hover:bg-selected focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none",
        selected:
          "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary/90",
        today: "[&>button]:font-semibold [&>button]:text-brand-text",
        outside: "text-ink-ghost",
        disabled: "text-ink-ghost opacity-50",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <CaretLeftIcon className="size-3.5" />
          ) : (
            <CaretRightIcon className="size-3.5" />
          ),
      }}
      {...props}
    />
  );
}
