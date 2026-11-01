import type { ObjectRef } from "../object-ref";
import { httpsUrl } from "./url";

const DOCS =
  /^\/(?:document|spreadsheets|presentation|forms|drawings)\/d\/([\w-]+)/;
const FILE = /^\/file\/d\/([\w-]+)/;

const fileIdOf = (url: URL) => {
  if (url.hostname === "docs.google.com") {
    return DOCS.exec(url.pathname)?.[1];
  }
  return url.hostname === "drive.google.com"
    ? (FILE.exec(url.pathname)?.[1] ?? url.searchParams.get("id"))
    : undefined;
};

export const parseGoogleDrive = (raw: string): ObjectRef | null => {
  const url = httpsUrl(raw);
  const fileId = url === null ? undefined : fileIdOf(url);
  return fileId
    ? { _tag: "RemoteFile", provider: "google-drive", fileId }
    : null;
};
