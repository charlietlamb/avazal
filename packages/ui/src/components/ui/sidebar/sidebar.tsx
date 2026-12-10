import * as React from "react"
import "@avazal/ui/lib/theme/css-variables"

import {
  ResizableHandle,
  ResizablePanel,
  usePanelRef,
} from "@avazal/ui/components/ui/resizable"
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider"
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@avazal/ui/components/ui/dialog/sheet"
import { cn } from "@avazal/ui/lib/utils"

const SIDEBAR_WIDTH_MOBILE = "18rem"
const SIDEBAR_MIN_WIDTH = 240
const SIDEBAR_MAX_WIDTH = 480
const SIDEBAR_PANEL = "sidebar"
const RAIL_WIDTH = 48

function Sidebar({
  className,
  children,
  dir,
  rail,
  ...props
}: React.ComponentProps<"div"> & { readonly rail?: React.ReactNode }) {
  const {
    isMobile,
    open,
    state,
    openMobile,
    setOpen,
    setOpenMobile,
    width,
    setWidth,
    defaultWidth,
    preview,
  } = useSidebar()
  const { inPane } = usePaneScope()
  const panel = usePanelRef()
  const hasRail = rail !== undefined
  const hidden = !open && (!hasRail || preview.active === null)

  React.useEffect(() => {
    const handle = panel.current
    if (handle === null || handle.isCollapsed() !== open) {
      return
    }
    if (open) {
      handle.resize(`${width}px`)
    } else {
      setWidth(handle.getSize().inPixels)
      handle.collapse()
    }
  }, [open, panel, setWidth, width])

  if (inPane) {
    return null
  }

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
        <SheetContent
          dir={dir}
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          className="w-(--sidebar-width) bg-sidebar p-0 text-sidebar-foreground"
          style={{ "--sidebar-width": SIDEBAR_WIDTH_MOBILE }}
          side="left"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Sidebar</SheetTitle>
            <SheetDescription>Displays the mobile sidebar.</SheetDescription>
          </SheetHeader>
          <div className={cn("flex h-full w-full", !hasRail && "flex-col")}>
            {rail}
            {children}
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <>
      <ResizablePanel
        collapsible
        collapsedSize={hasRail ? RAIL_WIDTH : 0}
        defaultSize={defaultWidth}
        groupResizeBehavior="preserve-pixel-size"
        id={SIDEBAR_PANEL}
        maxSize={SIDEBAR_MAX_WIDTH}
        minSize={Math.min(SIDEBAR_MIN_WIDTH, defaultWidth)}
        onResize={({ inPixels }) => {
          const expanded = inPixels > (hasRail ? RAIL_WIDTH + 1 : 0)
          if (expanded) {
            setWidth(inPixels)
          }
          if (expanded !== open) {
            setOpen(expanded)
          }
        }}
        panelRef={panel}
      >
        <div
          className="group peer h-full text-sidebar-foreground"
          data-state={state}
          data-collapsible={state === "collapsed" ? "offcanvas" : ""}
          data-variant="inset"
          data-side="left"
          data-slot="sidebar"
        >
          {hasRail ? (
            <div className="fixed inset-y-0 left-0 z-10 bg-sidebar" data-sidebar-rail="">
              {rail}
            </div>
          ) : null}
          <div
            aria-hidden={hidden || undefined}
            inert={hidden}
            data-slot="sidebar-container"
            data-side="left"
            className={cn(
              "fixed inset-y-0 left-0 z-10 flex h-svh w-(--sidebar-width)",
              hasRail
                ? "workspace-sidebar"
                : "group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]",
              className
            )}
            {...props}
            {...(hasRail
              ? {
                  id: preview.id,
                  ref: preview.panel,
                  tabIndex: -1,
                  "data-sidebar-preview": open ? "docked" : (preview.active ?? "hidden"),
                  onBlur: preview.scheduleClose,
                  onPointerEnter: preview.enterPanel,
                  onPointerLeave: preview.leavePanel,
                }
              : {})}
          >
            <div
              data-sidebar="sidebar"
              data-slot="sidebar-inner"
              className="flex size-full flex-col bg-sidebar"
            >
              {children}
            </div>
          </div>
        </div>
      </ResizablePanel>
      <ResizableHandle
        aria-label="Resize sidebar"
        className={cn("z-20 bg-transparent after:w-3", hasRail && !open && "pointer-events-none")}
        disabled={hasRail && !open}
      />
    </>
  )
}

export { Sidebar }
