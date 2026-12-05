import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { DialogPresenceContext } from "@avazal/ui/components/ui/dialog/dialog-presence-context"
import { MODAL, OVERLAY } from "@avazal/ui/lib/popup"
import { cn } from "@avazal/ui/lib/utils"
import { IconButton } from "@avazal/ui/components/buttons/icon-button"
import { XIcon } from "@phosphor-icons/react"

function Dialog({
  onOpenChangeComplete,
  open,
  ...props
}: DialogPrimitive.Root.Props) {
  const presence = React.use(DialogPresenceContext)
  return (
    <DialogPresenceContext value={null}>
      <DialogPrimitive.Root
        data-slot="dialog"
        onOpenChangeComplete={(next) => {
          onOpenChangeComplete?.(next)
          if (!next) {
            presence?.onExited()
          }
        }}
        open={open ?? presence?.open ?? true}
        {...props}
      />
    </DialogPresenceContext>
  )
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        OVERLAY,
        className
      )}
      {...props}
    />
  )
}

const DialogTrigger = DialogPrimitive.Trigger
const DialogClose = DialogPrimitive.Close

const DISPLAY_CONTENT =
  "flex w-140 flex-col rounded-palette border-0 bg-menu p-5 font-display shadow-dialog-display sm:max-w-[calc(100%-2rem)] [[data-slot=dialog-overlay]:has(~&)]:bg-display-scrim!"

const keyboardInitialFocus: NonNullable<DialogPrimitive.Popup.Props["initialFocus"]> =
  (openType) => openType === "keyboard"

function DialogContent({
  className,
  children,
  look,
  initialFocus = look === "display" ? keyboardInitialFocus : undefined,
  showCloseButton = look !== "display",
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  look?: "display"
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          MODAL,
          "gap-4 p-4 text-xs/relaxed [&>*]:min-w-0",
          look === "display" && DISPLAY_CONTENT,
          className
        )}
        initialFocus={initialFocus}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <IconButton
                aria-label="Close"
                className="absolute top-2 right-2"
                look="ghost"
              />
            }
          >
            <XIcon
            />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1", className)}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-sm font-medium", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-xs/relaxed text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
}
