import * as React from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog/dialog"
import { cn } from "@avazal/ui/lib/utils"

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  finalFocus,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
  title?: string
  description?: string
  className?: string
  showCloseButton?: boolean
  finalFocus?: React.ComponentProps<typeof DialogContent>["finalFocus"]
  children: React.ReactNode
}) {
  const popup = React.useRef<HTMLDivElement>(null)
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn(
          "top-1/3 translate-y-0 overflow-hidden p-0",
          className
        )}
        showCloseButton={showCloseButton}
        finalFocus={finalFocus}
        initialFocus={() =>
          popup.current?.querySelector<HTMLElement>("[cmdk-input]") ?? true
        }
        ref={popup}
      >
        {children}
      </DialogContent>
    </Dialog>
  )
}

export { CommandDialog }
