import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";

const GENERAL = /^general(?: \d+)?$/;
const CALENDAR = /\/calendar/;

interface PendingRead {
  aborted: boolean;
  started: boolean;
}

test("leaving a stalled conversation cancels the native API request", async ({
  browser,
}) => {
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    await window.goto("app://avazal/chat");
    const general = window
      .locator('[data-design="chat-sidebar"]')
      .getByRole("link", { name: GENERAL });
    const href = await general.getAttribute("href");
    const id = new URL(href ?? "", window.url()).searchParams.get(
      "conversation"
    );
    const path = `/v1/chat/conversations/${id}/messages`;
    await desktop.app.evaluate(({ net }, target) => {
      const pending: PendingRead = { aborted: false, started: false };
      Object.assign(globalThis, { pendingRead: pending });
      const original = net.fetch;
      net.fetch = (input, init) => {
        if (new URL(input.toString()).pathname !== target) {
          return original(input, init);
        }
        pending.started = true;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => {
              pending.aborted = true;
              reject(init.signal?.reason);
            },
            { once: true }
          );
        });
      };
    }, path);
    await general.click();
    await expect(
      window.getByRole("button", { name: "Close general", exact: true })
    ).toBeVisible({ timeout: 1500 });
    await expect
      .poll(() =>
        desktop.app.evaluate(
          () => Reflect.get(globalThis, "pendingRead").started
        )
      )
      .toBe(true);
    await window
      .getByRole("navigation", { name: "Apps" })
      .getByRole("link", { name: "Calendar" })
      .click();
    await expect(window).toHaveURL(CALENDAR);
    await expect
      .poll(
        () =>
          desktop.app.evaluate(
            () => Reflect.get(globalThis, "pendingRead").aborted
          ),
        { timeout: 3000 }
      )
      .toBe(true);
    await expect(
      window.locator('[data-sonner-toast][data-type="error"]')
    ).toHaveCount(0);
    await window.screenshot({
      path: test.info().outputPath("navigation-cancelled.png"),
    });
  } finally {
    await desktop.app.close();
  }
});
