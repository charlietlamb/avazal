import { expect, test } from "bun:test";
import type { SlackSignInOutcome } from "@avazal/schema/desktop/desktop";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { FullSyncProgress } from "@/components/chat/connect/full-sync-progress";
import { SidebarFullSync } from "@/components/chat/sidebar/sidebar-full-sync";
import { withDom } from "@/testing/render-hook";

const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
  );

const signIn = () => Promise.resolve(null);

test("a signed-out workspace offers Full sync with what it does", () => {
  const html = render(<SidebarFullSync reason="signed_out" signIn={signIn} />);
  expect(html).toContain("See all of Slack in Avazal");
  expect(html).toContain("You sign in on Slack&#x27;s own page");
  expect(html).toContain("Turn on Full sync");
});

test("a different Slack account asks to switch without the Full sync pitch", () => {
  const html = render(
    <SidebarFullSync reason="account_mismatch" signIn={signIn} />
  );
  expect(html).toContain("Switch Slack account");
  expect(html).not.toContain("Unlocks a deeper Slack integration");
});

test("importing shows channels done out of the total", () => {
  const html = render(
    <FullSyncProgress count={{ done: 9, total: 24 }} fullSync />
  );
  expect(html).toContain("Full sync is on");
  expect(html).toContain("9 of 24 channels");
});

const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const afterSignIn = (outcome: SlackSignInOutcome | Error | null) =>
  withDom(async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await act(() =>
        root.render(
          <QueryClientProvider client={new QueryClient()}>
            <SidebarFullSync
              reason="signed_out"
              signIn={() =>
                outcome instanceof Error
                  ? Promise.reject(outcome)
                  : Promise.resolve(outcome)
              }
            />
          </QueryClientProvider>
        )
      );
      await act(() => container.querySelector("button")?.click());
      await settle();
      return container.querySelector("[role=status]")?.textContent ?? null;
    } finally {
      await act(() => root.unmount());
    }
  });

test("a Slack sign-in that times out or fails says so on the card", async () => {
  expect(await afterSignIn("timed_out")).toBe(
    "Slack sign-in timed out. Try again."
  );
  expect(await afterSignIn(new Error("Desktop call rejected"))).toBe(
    "Slack sign-in didn't finish. Try again."
  );
  expect(await afterSignIn("failed")).toBe(
    "Slack sign-in didn't finish. Try again."
  );
});

test("a finished or closed Slack sign-in adds nothing to the card", async () => {
  expect(await afterSignIn("signed_in")).toBeNull();
  expect(await afterSignIn("cancelled")).toBeNull();
  expect(await afterSignIn(null)).toBeNull();
});
