import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { desktopWorkspaceHref } from "@avazal/schema/public/workspace-path";
import { Either, Option } from "effect";

const resumePathOf = (url: string) => {
  const { pathname, search, hash } = new URL(url);
  return `${pathname}${search}${hash}`;
};

export const saveResumePath = (file: string, url: string) => {
  const saved = Either.try({
    try: () => writeFileSync(file, resumePathOf(url)),
    catch: String,
  });
  if (Either.isLeft(saved)) {
    console.error(`resume path not saved: ${saved.left}`);
  }
};

export const takeResumePath = (file: string): string | null =>
  Either.getRight(
    Either.try(() => {
      const path = readFileSync(file, "utf8");
      rmSync(file, { force: true });
      return path;
    })
  ).pipe(
    Option.filter((path) => path.startsWith("/") && !path.startsWith("//")),
    Option.map(desktopWorkspaceHref),
    Option.getOrNull
  );
