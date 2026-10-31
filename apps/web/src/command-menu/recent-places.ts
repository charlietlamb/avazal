import { Option, Schema } from "effect";
import { useSyncExternalStore } from "react";
import {
  ChatTab,
  DocumentTab,
  HomeTab,
  SectionTab,
  SettingsTab,
  ThreadTab,
} from "@/tabs/tab-model";

export const MAX_RECENT_PLACES = 8;

export const RecentPlace = Schema.Union(
  ChatTab,
  ThreadTab,
  DocumentTab,
  SectionTab,
  HomeTab,
  SettingsTab
);
export type RecentPlace = typeof RecentPlace.Type;

const STORAGE_KEY = "avazal:recent-places:v1";
const EMPTY: readonly RecentPlace[] = [];
const decodePlaces = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Array(RecentPlace))
);
const listeners = new Set<() => void>();
let cache: readonly RecentPlace[] | null = null;

const readStored = (): readonly RecentPlace[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null
      ? EMPTY
      : Option.getOrElse(decodePlaces(stored), () => EMPTY);
  } catch {
    return EMPTY;
  }
};

const snapshot = () => {
  cache ??= readStored();
  return cache;
};

const persist = (places: readonly RecentPlace[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
    return true;
  } catch {
    return false;
  }
};

const samePlace = (a: RecentPlace, b: RecentPlace) =>
  a.id === b.id && JSON.stringify(a) === JSON.stringify(b);

export const withRecentPlace = (
  places: readonly RecentPlace[],
  place: RecentPlace
): readonly RecentPlace[] => {
  const first = places[0];
  if (first !== undefined && samePlace(first, place)) {
    return places;
  }
  return [place, ...places.filter((entry) => entry.id !== place.id)].slice(
    0,
    MAX_RECENT_PLACES
  );
};

export const recordRecentPlace = (place: RecentPlace) => {
  const next = withRecentPlace(snapshot(), place);
  if (next === cache) {
    return;
  }
  cache = next;
  persist(next);
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useRecentPlaces = () =>
  useSyncExternalStore(subscribe, snapshot, () => EMPTY);
