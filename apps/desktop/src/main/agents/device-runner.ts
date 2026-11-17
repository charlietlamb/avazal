import type { DeviceFoldersChange } from "@avazal/schema/desktop/device-folders";
import { sessionIdentity } from "../auth/api-session";
import type { CookieJar } from "../auth/cookie-jar";
import { DeviceSessionEnded, makeDeviceClient } from "./device-client";
import { deviceLoop } from "./device-loop";
import type { FolderStore } from "./folders";

export const makeDeviceRunner = (
  apiUrl: string,
  jar: CookieJar,
  store: FolderStore,
  chooseFolder: () => Promise<string | undefined>
) => {
  const client = makeDeviceClient(apiUrl, jar);
  let active:
    | { scope: string; identity: string; abort: AbortController }
    | undefined;
  let checking = false;
  let stopped = false;
  let signedOutIdentity: string | undefined;
  const stopActive = () => {
    active?.abort.abort();
    active = undefined;
  };
  const wake = async () => {
    if (checking || stopped) {
      return;
    }
    const identity = sessionIdentity(jar.header());
    if (identity === signedOutIdentity) {
      return;
    }
    if (active !== undefined && identity !== active.identity) {
      stopActive();
    }
    checking = true;
    try {
      const scope = await client.session(AbortSignal.timeout(5000));
      if (
        stopped ||
        identity === signedOutIdentity ||
        identity !== sessionIdentity(jar.header())
      ) {
        return;
      }
      if (active?.scope === scope) {
        return;
      }
      stopActive();
      const abort = new AbortController();
      active = { scope, identity, abort };
      deviceLoop(scope, store, client, abort.signal)
        .catch(() => undefined)
        .finally(() => {
          if (active?.abort === abort) {
            active = undefined;
          }
        });
    } catch (error) {
      if (
        error instanceof DeviceSessionEnded ||
        identity === "" ||
        !jar.header().includes("session_token")
      ) {
        stopActive();
      }
    } finally {
      checking = false;
    }
  };
  const timer = setInterval(() => {
    wake().catch(() => undefined);
  }, 5000);
  wake().catch(() => undefined);
  return {
    wake: () => {
      wake().catch(() => undefined);
    },
    signedOut: () => {
      signedOutIdentity = sessionIdentity(jar.header());
      stopActive();
    },
    stop: () => {
      stopped = true;
      clearInterval(timer);
      stopActive();
    },
    control: async (change: DeviceFoldersChange) => {
      const signal = AbortSignal.timeout(5000);
      const scope = await client.session(signal);
      await store.device(scope);
      if (change._tag === "Add") {
        const chosen = await chooseFolder();
        if (chosen !== undefined) {
          if ((await client.session(AbortSignal.timeout(5000))) !== scope) {
            throw new Error("Your workspace changed. Choose the folder again.");
          }
          await store.add(scope, chosen);
        }
      }
      if (change._tag === "Remove") {
        await store.remove(scope, change.id);
      }
      return store.list(scope).map(({ id, label }) => ({ id, label }));
    },
  };
};
