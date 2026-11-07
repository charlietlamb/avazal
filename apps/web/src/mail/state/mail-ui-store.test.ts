import { expect, test } from "bun:test";
import { createMailUiStore } from "@/mail/state/use-mail-ui";

test("a cursor move updates the state and notifies subscribers", () => {
  const store = createMailUiStore();
  const seen: (string | null)[] = [];
  store.subscribe(() => seen.push(store.getState().cursor));
  store.dispatch({ type: "cursor", id: "mthr_1" });
  store.dispatch({ type: "cursor", id: "mthr_2" });
  expect(seen).toEqual(["mthr_1", "mthr_2"]);
});

test("an unsubscribed listener hears nothing", () => {
  const store = createMailUiStore();
  const seen: string[] = [];
  const unsubscribe = store.subscribe(() => seen.push("heard"));
  unsubscribe();
  store.dispatch({ type: "togglePane" });
  expect(seen).toEqual([]);
  expect(store.getState().paneOpen).toBe(true);
});
