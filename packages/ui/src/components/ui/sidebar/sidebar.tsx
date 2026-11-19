import * as React from "react"
import "@avazal/ui/lib/theme/css-variables"

import {
  ResizableHandle,
  ResizablePanel,
  usePanelRef,
} from "@avazal/ui/components/ui/resizable"
import {
  SIDEBAR_WIDTH,
  useSidebar,
} from "@avazal/ui/components/ui/sidebar/sidebar-provider"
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

function Sidebar({
  className,
  children,
  dir,
  ...props
}: React.ComponentProps<"div">) {
  const {
    isMobile,
    open,
    state,
    openMobile,
    setOpen,
    setOpenMobile,
    setWidth,
  } = useSidebar()
  const { inPane } = usePaneScope()
  const panel = usePanelRef()

  React.useEffect(() => {
    const handle = panel.current
    if (handle === null || handle.isCollapsed() !== open) {
      return
    }
    if (open) {
      handle.expand()
    } else {
      handle.collapse()
    }
  }, [open, panel])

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
          <div className="flex h-full w-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <>
      <ResizablePanel
        collapsible
        defaultSize={SIDEBAR_WIDTH}
        groupResizeBehavior="preserve-pixel-size"
        id={SIDEBAR_PANEL}
        maxSize={SIDEBAR_MAX_WIDTH}
        minSize={SIDEBAR_MIN_WIDTH}
        onResize={({ inPixels }) => {
          if (inPixels > 0) {
            setWidth(inPixels)
          }
          if ((inPixels > 0) !== open) {
            setOpen(inPixels > 0)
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
          <div
            data-slot="sidebar-container"
            data-side="left"
            className={cn(
              "fixed inset-y-0 left-0 z-10 flex h-svh w-(--sidebar-width) transition-[left,right] duration-200 ease-linear group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]",
              className
            )}
            {...props}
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
        className="z-20 bg-transparent transition-colors after:w-3 hover:bg-line-strong focus-visible:bg-line-strong data-[separator=active]:bg-line-strong"
      />
    </>
  )
}

export { Sidebar }
