import { expect, type Page, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  SLACK_TIMEOUT_MS,
  TEAM_ID,
} from "../real-slack/connect-workspace";
import { relaySlackEvents } from "../real-slack/event-relay";
import { slackCall } from "../real-slack/slack-sidebar";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  type SlackState,
} from "../real-slack/slack-state";

interface SlackZone {
  readonly automatic: boolean;
  readonly tz: string;
}

const slackZone = async (state: SlackState, user: string) => {
  const [{ user: info }, { prefs }] = await Promise.all([
    slackCall<{ user: { tz: string } }>(state, "users.info", { user }),
    slackCall<{ prefs: { set_tz_automatically: boolean } }>(
      state,
      "users.prefs.get",
      { prefs: "set_tz_automatically" }
    ),
  ]);
  return { tz: info.tz, automatic: prefs.set_tz_automatically } as SlackZone;
};

const setSlackZone = async (state: SlackState, zone: SlackZone) => {
  await slackCall(state, "users.prefs.set", {
    name: "set_tz_automatically",
    value: String(zone.automatic),
  });
  await slackCall(state, "users.prefs.set", { name: "tz", value: zone.tz });
};

const avazalZone = (window: Page, workspaceId: string, memberId: string) =>
  window.evaluate(
    async ([workspace, member]) =>
      (
        (await (
          await fetch(`/v1/chat/workspaces/${workspace}/members/${member}`)
        ).json()) as { member: { timeZone: string | null } }
      ).member.timeZone,
    [workspaceId, memberId] as const
  );

const shoot = async (window: Page, name: string) => {
  await window.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished))
  );
  await window.screenshot({ path: test.info().outputPath(`${name}.png`) });
};

test("@real-slack time zone changes in Avazal reach Slack and back", async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const me = (await slackCall<{ user_id: string }>(parity, "auth.test"))
    .user_id;
  const before = await slackZone(parity, me);
  await setSlackZone(parity, { tz: "Europe/London", automatic: true });
  const desktop = await launchDesktop();
  const { window } = desktop;
  const relay = await relaySlackEvents({
    memberId: me,
    signingSecret: process.env.SLACK_SIGNING_SECRET ?? "",
    state: parity,
    teamId: TEAM_ID,
    webhookUrl: `http://127.0.0.1:${process.env.PORT}/webhooks/slack/events`,
  });
  const dialog = window.getByRole("dialog", { name: "Edit your profile" });
  const picker = dialog.getByLabel("Time zone");
  const openEditor = async () => {
    await window.getByRole("button", { name: "Account and status" }).click();
    await window.getByRole("menuitem", { name: "Edit profile" }).click();
    await expect(dialog).toBeVisible();
  };
  try {
    await desktop.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.setBounds({ width: 1280, height: 860 })
    );
    await window.emulateMedia({ colorScheme: "dark" });
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));
    await window.goto(`app://avazal/chat?workspace=${workspaceId}`);

    await test.step("the editor shows Slack's zone and that it is automatic", async () => {
      await openEditor();
      await expect(picker).toContainText("London", {
        timeout: SLACK_TIMEOUT_MS,
      });
      await expect(picker).toContainText("Automatic");
      await expect(dialog.getByText("Change in Slack")).toHaveCount(0);
      await shoot(window, "1-closed");
    });

    await test.step("search and pick Tokyo with the keyboard", async () => {
      await picker.click();
      const search = window.getByRole("textbox", { name: "Search time zones" });
      await expect(search).toBeFocused();
      await expect(
        window.getByRole("menuitemcheckbox", { name: "Set automatically" })
      ).toHaveAttribute("aria-checked", "true");
      await shoot(window, "2-picker-open");
      await search.fill("tokyo");
      await expect(window.getByRole("menuitemcheckbox")).toHaveCount(1);
      await shoot(window, "3-searching");
      await search.press("ArrowDown");
      await window.keyboard.press("Enter");
      await expect(picker).toContainText("Tokyo");
      await expect(picker).not.toContainText("Automatic");
      await shoot(window, "4-picked");
    });

    await test.step("Save changes writes Slack's zone and Avazal's profile", async () => {
      await dialog.getByRole("button", { name: "Save changes" }).click();
      await expect(dialog).toBeHidden({ timeout: SLACK_TIMEOUT_MS });
      expect(await slackZone(parity, me)).toEqual({
        tz: "Asia/Tokyo",
        automatic: false,
      });
      await expect
        .poll(() => avazalZone(window, workspaceId, me), {
          timeout: SLACK_TIMEOUT_MS,
        })
        .toBe("Asia/Tokyo");
      await openEditor();
      await expect(picker).toContainText("Tokyo");
      await shoot(window, "5-saved");
      await window.keyboard.press("Escape");
    });

    await test.step("a change made in Slack reaches Avazal", async () => {
      await setSlackZone(parity, { tz: "America/New_York", automatic: false });
      await expect
        .poll(() => avazalZone(window, workspaceId, me), {
          timeout: SLACK_TIMEOUT_MS,
          intervals: [2000],
        })
        .toBe("America/New_York");
      await openEditor();
      await expect(picker).toContainText("New York");
      await shoot(window, "6-changed-in-slack");
    });
  } finally {
    relay.close();
    await setSlackZone(parity, before).catch(() => undefined);
    await desktop.app.close();
  }
});
