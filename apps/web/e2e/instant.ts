import { expect, type Page } from "@playwright/test";

const INSTANT_MS = 300;
const GIVE_UP_MS = 5000;
const LOADING_MARKS = [
  "[role=status]:not([data-sync-state])",
  "[aria-busy=true]",
  "[data-skeleton]",
  ".animate-spin",
  "[aria-label='Opening canvas']",
  ".canvas-skeleton",
  "[data-design=todo-skeleton]",
  "[data-design=board-skeleton]",
];

export const loadingIn = (...scopes: readonly string[]) =>
  scopes
    .flatMap((scope) => LOADING_MARKS.map((mark) => `${scope} ${mark}`))
    .join(", ");

export interface Opened {
  readonly loading: string | null;
  readonly ms: number;
}

export interface OpenTarget {
  readonly click: string;
  readonly clickText?: string;
  readonly loading: string;
  readonly shown: string;
  readonly shownText?: string;
}

/* Clicks inside the page and watches every mutation, so a loading state that
   flashes for a single frame is caught and the time excludes Playwright's own
   round trips. */
export const openTimed = (page: Page, target: OpenTarget) =>
  page.evaluate(
    ({ giveUpMs, target }) =>
      new Promise<Opened>((resolve) => {
        const matches = (element: Element, text?: string) =>
          text === undefined || (element.textContent ?? "").includes(text);
        const link = [...document.querySelectorAll<HTMLElement>(target.click)]
          .filter((element) => matches(element, target.clickText))
          .at(-1);
        let loading: string | null = null;
        const observer = new MutationObserver(() => {
          loading ??=
            document.querySelector(target.loading)?.outerHTML.slice(0, 160) ??
            null;
        });
        observer.observe(document.body, {
          attributes: true,
          childList: true,
          subtree: true,
        });
        const started = performance.now();
        link?.click();
        const check = () => {
          const elapsed = performance.now() - started;
          const shown = [...document.querySelectorAll(target.shown)].some(
            (element) => matches(element, target.shownText)
          );
          if (shown || elapsed > giveUpMs || link === undefined) {
            observer.disconnect();
            resolve({
              ms: shown ? elapsed : Number.POSITIVE_INFINITY,
              loading: link === undefined ? `no ${target.click}` : loading,
            });
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      }),
    { giveUpMs: GIVE_UP_MS, target }
  );

export const persistedCount = (page: Page, marker: string) =>
  page.evaluate(async (marker) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("avazal-device-cache", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const manifest = await new Promise<{ hashes?: string[] } | undefined>(
      (resolve) => {
        const request = database
          .transaction("entries")
          .objectStore("entries")
          .get(`cache:${localStorage.getItem("avazal:device-user")}`);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(undefined);
      }
    );
    return (manifest?.hashes ?? []).filter((hash) => hash.includes(marker))
      .length;
  }, marker);

export const describeOpens = (opens: ReadonlyMap<string, Opened>) =>
  [...opens]
    .map(
      ([name, { ms, loading }]) =>
        `${name} ${ms.toFixed(0)}ms${loading === null ? "" : ` (loading: ${loading})`}`
    )
    .join(", ");

export const expectInstant = (opens: ReadonlyMap<string, Opened>) => {
  const summary = describeOpens(opens);
  expect(opens.size, "surfaces opened").toBeGreaterThan(0);
  expect(
    [...opens.values()].flatMap(({ loading }) => loading ?? []),
    `loading indicators while opening: ${summary}`
  ).toEqual([]);
  expect(
    Math.max(...[...opens.values()].map(({ ms }) => ms)),
    summary
  ).toBeLessThan(INSTANT_MS);
};
