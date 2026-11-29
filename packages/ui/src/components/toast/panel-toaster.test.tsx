import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const { restore, window } = installDom();

afterAll(restore);

test("panel toasts follow the open lightbox and survive it closing", async () => {
  const { PanelToaster } = await import("@avazal/ui/components/toast/sonner");
  const { notifyPanel } = await import("@avazal/ui/lib/notifications/notify");
  const { toastHostRef } = await import(
    "@avazal/ui/lib/notifications/toast-host"
  );
  const panel = window.document.createElement("main");
  const lightbox = window.document.createElement("div");
  window.document.body.append(panel, lightbox);
  const root = createRoot(panel as never);
  const holdsToaster = (element: typeof panel) =>
    element.querySelector("section") !== null;
  const claim = toastHostRef();

  await act(() => root.render(<PanelToaster />));
  expect(holdsToaster(panel)).toBe(true);

  await act(() => claim(lightbox as never));
  await act(async () => {
    notifyPanel(
      "saved",
      () => <span>Saved</span>,
      60_000,
      () => undefined
    );
    await Bun.sleep(20);
  });
  expect(holdsToaster(lightbox)).toBe(true);
  expect(lightbox.textContent).toContain("Saved");

  await act(() => claim(null));
  expect(holdsToaster(panel)).toBe(true);
  expect(panel.textContent).toContain("Saved");

  await act(() => root.unmount());
  expect(holdsToaster(window.document.body)).toBe(false);
});

test("a panel toast sent while no panel toaster is mounted shows once one mounts", async () => {
  const { PanelToaster } = await import("@avazal/ui/components/toast/sonner");
  const { notifyPanel } = await import("@avazal/ui/lib/notifications/notify");
  notifyPanel(
    "moved",
    () => <span>Triage now belongs to you</span>,
    60_000,
    () => undefined
  );
  const panel = window.document.createElement("main");
  window.document.body.append(panel);
  const root = createRoot(panel as never);
  await act(() => root.render(<PanelToaster />));
  await act(() => Bun.sleep(20));
  expect(panel.textContent).toContain("Triage now belongs to you");
  await act(() => root.unmount());
});
