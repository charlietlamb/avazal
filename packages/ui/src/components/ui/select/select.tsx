import { Select as SelectPrimitive } from "@base-ui/react/select"

import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants"
import { PILL_VARIANT } from "@avazal/ui/lib/pill"
import { MENU_ITEM, MENU_LABEL } from "@avazal/ui/lib/popup"
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus"
import { cn } from "@avazal/ui/lib/utils"
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react"

const Select = SelectPrimitive.Root

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex min-w-0 flex-1 text-left", className)}
      {...props}
    />
  )
}

const TRIGGER_BASE =
  "w-fit justify-between gap-2 data-placeholder:text-muted-foreground *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2"

type TriggerSize = "sm" | "default" | "lg"

const TRIGGER_VARIANTS = {
  compact: () =>
    cn(
      "flex h-7 w-28 shrink-0 cursor-default items-center gap-1.5 rounded-control pr-2 pl-2.5 text-ink-secondary text-label/4.5 outline-none [&>svg]:size-3 [&>svg]:text-icon",
      FOCUS_RING_INSET
    ),
  default: (size: TriggerSize) =>
    cn(buttonVariants({ size, variant: "outline" }), TRIGGER_BASE),
  ghost: (size: TriggerSize) =>
    cn(
      buttonVariants({ size, variant: "ghost" }),
      TRIGGER_BASE,
      "text-muted-foreground hover:text-foreground"
    ),
  pill: () =>
    cn(
      TRIGGER_BASE,
      PILL_VARIANT.filter,
      "text-label leading-4 data-popup-open:bg-alpha-8 [&_svg]:size-2.5 [&_svg]:text-ink-muted"
    ),
} as const

function SelectTrigger({
  className,
  size = "default",
  variant = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: TriggerSize
  variant?: keyof typeof TRIGGER_VARIANTS
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(TRIGGER_VARIANTS[variant](size), className)}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon
        render={
          <CaretDownIcon className="pointer-events-none size-4 text-muted-foreground" />
        }
      />
    </SelectPrimitive.Trigger>
  )
}

function SelectItem({
  className,
  children,
  variant = "default",
  ...props
}: SelectPrimitive.Item.Props & { variant?: "compact" | "default" }) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        MENU_ITEM,
        variant === "compact"
          ? "h-7 rounded-md data-selected:bg-transparent data-selected:data-highlighted:bg-menu-selected"
          : "pr-8 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      {variant === "default" && (
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-2 flex items-center justify-center" />
        }
      >
        <CheckIcon className="pointer-events-none" />
      </SelectPrimitive.ItemIndicator>
      )}
    </SelectPrimitive.Item>
  )
}

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("py-0.5", className)}
      {...props}
    />
  )
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn(MENU_LABEL, className)}
      {...props}
    />
  )
}

export {
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
}
