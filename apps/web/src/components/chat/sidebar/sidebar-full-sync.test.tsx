import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FullSyncProgress } from "@/components/chat/connect/full-sync-progress";
import { SidebarFullSync } from "@/components/chat/sidebar/sidebar-full-sync";

const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
  );

const signIn = () => Promise.resolve();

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
