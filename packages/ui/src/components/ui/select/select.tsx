import { Select as SelectPrimitive } from "@base-ui/react/select"

import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants"
import { PILL_VARIANT } from "@avazal/ui/lib/pill"
import { MENU_ITEM, MENU_LABEL } from "@avazal/ui/lib/popup"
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
  indicatorSide = "end",
  children,
  ...props
}: SelectPrimitive.Item.Props & { indicatorSide?: "start" | "end" }) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        MENU_ITEM,
        indicatorSide === "start" ? "pl-8" : "pr-8",
        "*:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className={cn("pointer-events-none absolute flex items-center justify-center", indicatorSide === "start" ? "left-2" : "right-2")} />
        }
      >
        <CheckIcon className="pointer-events-none" />
      </SelectPrimitive.ItemIndicator>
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
