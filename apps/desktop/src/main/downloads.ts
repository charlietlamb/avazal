import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { basename, extname, join } from "node:path";
import type { SavedDownload } from "@avazal/schema/desktop/desktop";
import { type Session, shell } from "electron";

export const freePath = (
  dir: string,
  name: string,
  taken: (path: string) => boolean
) => {
  const safe = basename(name) || "download";
  const ext = extname(safe);
  const stem = safe.slice(0, safe.length - ext.length);
  let path = join(dir, safe);
  for (let copy = 1; taken(path); copy += 1) {
    path = join(dir, `${stem} (${copy})${ext}`);
  }
  return path;
};

export const saveDownloads = ({
  dir,
  onSaved,
  session,
}: {
  readonly dir: () => string;
  readonly onSaved: (download: SavedDownload) => void;
  readonly session: Session;
}) => {
  const saved = new Map<string, string>();
  const pending = new Set<string>();
  session.on("will-download", (_event, item) => {
    const path = freePath(
      dir(),
      item.getFilename(),
      (candidate) => pending.has(candidate) || existsSync(candidate)
    );
    pending.add(path);
    item.setSavePath(path);
    item.once("done", (_done, state) => {
      pending.delete(path);
      const id = randomUUID();
      const completed = state === "completed";
      if (completed) {
        saved.set(id, path);
      }
      onSaved({ id, name: basename(path), completed });
    });
  });
  return (id: string) => {
    const path = saved.get(id);
    if (path !== undefined) {
      shell.showItemInFolder(path);
    }
  };
};
