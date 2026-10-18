import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { SURFACE_RING } from "@avazal/ui/lib/surface"
import { cn } from "@avazal/ui/lib/utils"

const badgeVariants = cva(
  `skeleton:skeleton-block group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden border border-border whitespace-nowrap shadow-sm transition-surface ${SURFACE_RING} focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3`,
  {
    variants: {
      variant: {
        secondary:
          "bg-card text-foreground dark:bg-muted [a]:hover:bg-alpha-4",
      },
      size: {
        sm: "h-6 gap-1.5 rounded-md px-2 text-xs font-medium",
        xs: "h-5 gap-1 rounded-md px-2 text-3xs font-medium",
      },
    },
    defaultVariants: {
      size: "sm",
      variant: "secondary",
    },
  }
)

function Badge({
  className,
  size = "sm",
  variant = "secondary",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ size, variant }), className),
      },
      props
    ),
    render,
    state: {
      size,
      slot: "badge",
      variant,
    },
  })
}

export { Badge }
