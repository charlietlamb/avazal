import { DESKTOP_ORIGIN } from "@avazal/schema/desktop-bridge";
import { app, type Session, shell, type WebContents } from "electron";

const EXTERNAL_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);
const ALLOWED_PERMISSIONS = new Set([
  "notifications",
  "clipboard-sanitized-write",
]);

export const isAppUrl = (url: string) =>
  url === DESKTOP_ORIGIN || url.startsWith(`${DESKTOP_ORIGIN}/`);

const isExternalUrl = (url: string) =>
  URL.canParse(url) && EXTERNAL_PROTOCOLS.has(new URL(url).protocol);

const openOutside = (url: string) => {
  if (isExternalUrl(url)) {
    shell.openExternal(url);
  }
};

const guardContents = (contents: WebContents) => {
  contents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  const keepInApp = (event: Electron.Event, url: string) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      openOutside(url);
    }
  };
  contents.on("will-navigate", keepInApp);
  contents.on("will-redirect", keepInApp);
  contents.on("will-attach-webview", (event) => event.preventDefault());
};

export const harden = (session: Session) => {
  session.setPermissionRequestHandler((_contents, permission, done) =>
    done(ALLOWED_PERMISSIONS.has(permission))
  );
  session.setPermissionCheckHandler((_contents, permission) =>
    ALLOWED_PERMISSIONS.has(permission)
  );
  app.on("web-contents-created", (_event, contents) => guardContents(contents));
};
