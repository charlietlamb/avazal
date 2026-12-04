# 0011. Pane and tab movement, pane header and desktop commands

Status: Accepted

## Context

Panes and tabs move into each other, share header bars, receive desktop menu commands and react to pointer gestures. The order of operations and the ownership of controls decide whether splits, history and focus survive.

## Decisions

### Moving a pane to a tab closes it first

The pane is closed first, so the split it leaves stays with the tab it came from. Applies to `apps/web/src/panes/open-in-new-tab.ts` (`movePaneToTab`).

### Background tabs move into a pane; the active tab is copied

A background tab moves into the pane, so its tab goes. The tab on screen is copied instead: closing it would drop the grid the pane lands in. Applies to `apps/web/src/panes/open-tab-in-pane.ts` (`openTabInPane`).

### Going back from a tab keeps its slot

Going back from a tab (an email to its list) turns it into the place it came from, in the same slot, so its split panes stay with it. Applies to `apps/web/src/tabs/store/tab-store.ts` (`returnTab`).

### A side surface and its thread share one header bar

A surface beside a thread shares the card's bar with it: the surface keeps back and forward, the thread the pane controls, and the thread takes both once the window is too narrow to show the surface (SidePane's `max-lg`). Applies to `apps/web/src/panes/pane-context.ts` (`PaneBarPart`, `PaneBarPartContext`).

### Header claims live in a store

Claims live in a store so only the header reacts, never the card's content. Applies to `apps/web/src/panes/pane-context.ts` (`usePaneHeaderSlot`).

### Header claims use a layout effect

The pane header goes before the first paint, not after, so the claim is made in a layout effect. Applies to `apps/web/src/panes/pane-context.ts` (`usePaneHeaderSlot`).

### Close commands close the pane inside a pane

Desktop menu ids that close the current tab close the pane instead when inside a pane. Applies to `apps/web/src/panes/use-pane-command-gate.ts` (`CLOSE_TAB`).

### Only the focused surface acts on a menu command

Desktop menu commands reach every mounted surface; only the focused one acts. Applies to `apps/web/src/panes/use-pane-command-gate.ts` (`usePaneCommandGate`).

### Link menus defer to more specific menus

Links that already have their own menu (messages, tabs, sidebar rows) claim the event first; text fields keep the browser's menu, via the `SKIP` selector. Applies to `apps/web/src/panes/link-menu.tsx` (`SKIP`, `spotAt`).

### A pane drag swallows the click that follows it

The click that follows the drag's pointerup must not also follow the link. Applies to `apps/web/src/panes/drag/pane-drag.tsx` (`swallowClick`).

### The tab strip is a drop target across its whole height

A pane dragged up to the tabs needs the pointer over the whole strip, so while dragging, the desktop app-region drag handle is disabled (`-webkit-app-region: no-drag`). Applies to `apps/web/src/styles/globals.css` (`[data-desktop][data-pane-dragging]`).
