import * as React from "react"
import "@avazal/ui/lib/theme/css-variables"

import { ResizablePanelGroup } from "@avazal/ui/components/ui/resizable"
import { useSidebarPreview } from "./use-sidebar-preview"
import { useIsMobile } from "@avazal/ui/hooks/use-mobile"
import { MissingProvider } from "@avazal/ui/lib/missing-provider"
import {
  SIDEBAR_COOKIE_MAX_AGE,
  SIDEBAR_COOKIE_NAME,
} from "@avazal/ui/lib/state/sidebar-cookie"
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope"
import { cn } from "@avazal/ui/lib/utils"

const SIDEBAR_WIDTH = 300
const SIDEBAR_WIDTH_ICON = "3rem"

type SidebarContextProps = {
  state: "expanded" | "collapsed"
  open: boolean
  setOpen: (open: boolean) => void
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
  width: number
  setWidth: (width: number) => void
  defaultWidth: number
  preview: ReturnType<typeof useSidebarPreview>
}

const SidebarContext = React.createContext<SidebarContextProps | null>(null)

const openListeners = new Set<() => void>()
let sharedOpen: boolean | null = null

const readOpen = () => {
  sharedOpen ??= !document.cookie
    .split("; ")
    .includes(`${SIDEBAR_COOKIE_NAME}=false`)
  return sharedOpen
}

const subscribeOpen = (listener: () => void) => {
  openListeners.add(listener)
  return () => {
    openListeners.delete(listener)
  }
}

const writeOpen = (value: boolean) => {
  sharedOpen = value
  document.cookie = `${SIDEBAR_COOKIE_NAME}=${value}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
  for (const listener of openListeners) {
    listener()
  }
}

function useSidebar() {
  const context = React.use(SidebarContext)
  if (!context) {
    throw new MissingProvider({ provider: "SidebarProvider", message: "useSidebar must be used within a SidebarProvider." })
  }

  return context
}

function SidebarProvider({
  defaultOpen = true,
  defaultWidth = SIDEBAR_WIDTH,
  defaultLayout,
  onLayoutChanged,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div"> &
  Pick<
    React.ComponentProps<typeof ResizablePanelGroup>,
    "defaultLayout" | "onLayoutChanged"
  > & {
    defaultOpen?: boolean
    defaultWidth?: number
  }) {
  const isMobile = useIsMobile()
  const { inPane } = usePaneScope()
  const [openMobile, setOpenMobile] = React.useState(false)
  const [width, setWidth] = React.useState(defaultWidth)
  const open = React.useSyncExternalStore(
    subscribeOpen,
    readOpen,
    () => defaultOpen
  )
  const setOpen = writeOpen

  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile((current) => !current)
      return
    }
    setOpen(!open)
  }, [isMobile, open, setOpen])

  const preview = useSidebarPreview(!(inPane || isMobile || open))
  const state = open ? "expanded" : "collapsed"

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      state,
      open,
      setOpen,
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
      width,
      setWidth,
      defaultWidth,
      preview,
    }),
    [state, open, setOpen, isMobile, openMobile, toggleSidebar, width, defaultWidth, preview]
  )

  const wrapper = {
    "data-slot": "sidebar-wrapper",
    style: {
      ...style,
      "--sidebar-width": `${width}px`,
      "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
    },
    className: cn(
      "group/sidebar-wrapper flex h-svh w-full overflow-hidden has-data-[variant=inset]:bg-sidebar",
      className,
      inPane && "h-full bg-transparent"
    ),
    ...props,
  }

  return (
    <SidebarContext value={contextValue}>
      {inPane ? (
        <div {...wrapper}>{children}</div>
      ) : (
        <ResizablePanelGroup
          {...wrapper}
          style={{ ...wrapper.style, height: undefined }}
          defaultLayout={defaultLayout}
          onLayoutChanged={onLayoutChanged}
          orientation="horizontal"
        >
          {children}
        </ResizablePanelGroup>
      )}
    </SidebarContext>
  )
}

export { SidebarProvider, useSidebar }
