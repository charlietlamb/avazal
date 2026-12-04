import { inWorkspace, WORKSPACE_PATHS } from "../../public/workspace-path";
import { isObjectId, type ObjectId, prefixOf } from "../object-id";
import type { ObjectRef } from "../object-ref";
import { VIEWABLE_PATH, viewablePath, viewableRef } from "../viewable";

const APP_ORIGIN = "https://www.avazal.com";

const APP_HOSTS: ReadonlySet<string> = new Set([
  "avazal.com",
  "www.avazal.com",
  "app.avazal.com",
]);

const OBJECT_PATH = /^\/o\/([^/]+)$/;

const PARAM_BY_PATH: Readonly<Record<string, string>> = {
  "/": "thread",
  "/inbox": "thread",
  "/calendar": "event",
  "/files": "document",
  "/chat": "conversation",
  "/agents": "run",
};

export const objectUrl = (
  id: ObjectId,
  message: string | null = null,
  origin = APP_ORIGIN
) =>
  `${origin}/o/${id}${message === null ? "" : `?${new URLSearchParams({ message })}`}`;

export const viewableUrl = (
  workspace: string,
  id: string,
  origin = APP_ORIGIN
) => `${origin}${viewablePath(workspace, id)}`;

export const runUrl = (id: ObjectId, origin = APP_ORIGIN) =>
  `${origin}${WORKSPACE_PATHS.agents}?${new URLSearchParams({ run: id })}`;

const idIn = (url: URL) => {
  const fromPath = OBJECT_PATH.exec(url.pathname)?.[1];
  if (fromPath !== undefined) {
    return decodeURIComponent(fromPath);
  }
  const param = PARAM_BY_PATH[inWorkspace(url.pathname)];
  return param === undefined || url.searchParams.has("compose")
    ? null
    : url.searchParams.get(param);
};

const appUrl = (raw: string, ownHost: string | null) => {
  if (!URL.canParse(raw, APP_ORIGIN)) {
    return null;
  }
  const url = new URL(raw, APP_ORIGIN);
  const relative = raw.startsWith("/");
  const known =
    url.protocol === "https:" &&
    (APP_HOSTS.has(url.host) || url.host === ownHost);
  const own = url.host === ownHost && url.host !== "";
  return relative || known || own ? url : null;
};

export const parseAvazal = (
  raw: string,
  ownHost: string | null = null
): ObjectRef | null => {
  const url = appUrl(raw, ownHost);
  const viewable = url === null ? undefined : VIEWABLE_PATH.exec(url.pathname);
  if (viewable?.[2] !== undefined) {
    return viewableRef(decodeURIComponent(viewable[2]));
  }
  const id = url === null ? null : idIn(url);
  if (url === null || !isObjectId(id)) {
    return null;
  }
  const chat = prefixOf(id) === "chcv";
  return {
    _tag: "Avazal",
    id,
    message: chat ? url.searchParams.get("message") : null,
    thread: chat ? url.searchParams.get("thread") : null,
  };
};
