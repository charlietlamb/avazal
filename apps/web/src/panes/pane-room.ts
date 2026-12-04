import { useSyncExternalStore } from "react";
import { createStore, useStore } from "@/lib/storage/external-store";
import {
  fitsSideBySide,
  type PaneLayout,
  roomFor,
  sideColumns,
} from "@/panes/pane-layout";

const QUERY = "(max-width: 1179px)";

const gridWidth = createStore<number | null>(null);

export const setGridWidth = (width: number) => gridWidth.set(Math.round(width));

const narrowWindow = () => window.matchMedia(QUERY).matches;

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

const useNarrowWindow = () =>
  useSyncExternalStore(subscribe, narrowWindow, () => false);

export const paneRoomOf = (layout: PaneLayout) =>
  roomFor(layout, gridWidth.get(), narrowWindow());

export const usePaneRoom = (layout: PaneLayout) =>
  roomFor(layout, useStore(gridWidth), useNarrowWindow());

export function useNarrowPanes(layout: PaneLayout) {
  const narrow = useNarrowWindow();
  const width = useStore(gridWidth);
  const columns = sideColumns(layout);
  return (
    narrow || (width !== null && columns > 0 && !fitsSideBySide(columns, width))
  );
}
