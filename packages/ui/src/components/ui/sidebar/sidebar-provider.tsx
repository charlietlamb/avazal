import * as React from "react"
import "@avazal/ui/lib/theme/css-variables"

import { useIsMobile } from "@avazal/ui/hooks/use-mobile"
import {
  SIDEBAR_COOKIE_MAX_AGE,
  SIDEBAR_COOKIE_NAME,
} from "@avazal/ui/lib/state/sidebar-cookie"
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope"
import { cn } from "@avazal/ui/lib/utils"

const SIDEBAR_WIDTH = "14rem"
const SIDEBAR_WIDTH_ICON = "3rem"

type SidebarContextProps = {
  state: "expanded" | "collapsed"
  open: boolean
  setOpen: (open: boolean) => void
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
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
    throw new Error("useSidebar must be used within a SidebarProvider.")
  }

  return context
}

function SidebarProvider({
  defaultOpen = true,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  defaultOpen?: boolean
}) {
  const isMobile = useIsMobile()
  const { inPane } = usePaneScope()
  const [openMobile, setOpenMobile] = React.useState(false)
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
    }),
    [state, open, setOpen, isMobile, openMobile, toggleSidebar]
  )

  return (
    <SidebarContext value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        style={{
          "--sidebar-width": SIDEBAR_WIDTH,
          "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
          ...style,
        }}
        className={cn(
          "group/sidebar-wrapper flex h-svh w-full overflow-hidden has-data-[variant=inset]:bg-sidebar",
          className,
          inPane && "h-full bg-transparent"
        )}
        {...props}
      >
        {children}
      </div>
    </SidebarContext>
  )
}

export { SidebarProvider, useSidebar }
