import type { BrowserWindow } from "electron";
import { slackTeams } from "./local-config";
import { isSlackPage } from "./request-policy";
import type { SlackSession } from "./slack-session";
import {
  delay,
  destroyWindow,
  guardNavigation,
  loadWithin,
  slackWindow,
} from "./slack-window";

const SLACK_ORIGIN = "https://app.slack.com";
const SLACK_CLIENT_URL = `${SLACK_ORIGIN}/client`;
const SLACK_STATIC_URL = `${SLACK_ORIGIN}/robots.txt`;
const CONFIG_EXPR = `location.origin === ${JSON.stringify(SLACK_ORIGIN)} ? localStorage.getItem('localConfig_v2') : null`;

export type SlackTeams = ReturnType<typeof slackTeams>;

type Found<A> = (teams: SlackTeams) => Promise<A | null>;

export const makeTokenWindows = (slack: SlackSession) => {
  const open = new Set<BrowserWindow>();

  const readTeams = async (window: BrowserWindow) => {
    if (window.isDestroyed()) {
      return slackTeams(null);
    }
    const raw: unknown = await window.webContents
      .executeJavaScript(CONFIG_EXPR, true)
      .catch(() => null);
    return slackTeams(raw);
  };

  const withTokenWindow = async <A>(
    use: (window: BrowserWindow) => Promise<A>
  ) => {
    const window = slackWindow(null);
    const contentsId = window.webContents.id;
    slack.readOnly.add(contentsId);
    open.add(window);
    window.webContents.setAudioMuted(true);
    guardNavigation(window, isSlackPage);
    try {
      return await use(window);
    } finally {
      open.delete(window);
      destroyWindow(window);
      slack.readOnly.delete(contentsId);
    }
  };

  const pollTeams = async <A>(
    window: BrowserWindow,
    tries: number,
    pollMs: number,
    found: Found<A>
  ) => {
    const fromStatic = await loadWithin(window, SLACK_STATIC_URL).then(
      async () => found(await readTeams(window))
    );
    if (fromStatic !== null) {
      return fromStatic;
    }
    await loadWithin(window, SLACK_CLIENT_URL);
    for (let i = 0; i < tries; i++) {
      if (window.isDestroyed()) {
        return null;
      }
      const result = await found(await readTeams(window));
      if (result !== null) {
        return result;
      }
      await delay(pollMs);
    }
    return null;
  };

  return {
    poll: <A>(tries: number, pollMs: number, found: Found<A>) =>
      withTokenWindow((window) => pollTeams(window, tries, pollMs, found)),
    stored: <A>(found: Found<A>) =>
      withTokenWindow(async (window) => {
        await loadWithin(window, SLACK_STATIC_URL);
        return found(await readTeams(window));
      }),
    closeAll: () => {
      for (const window of open) {
        destroyWindow(window);
      }
    },
  };
};

export type TokenWindows = ReturnType<typeof makeTokenWindows>;
