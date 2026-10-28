import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseSlackLink } from "@avazal/schema/slack-link";
import { shell } from "electron";

const exec = promisify(execFile);

export const openSlack = async (url: string) => {
  if (parseSlackLink(url) === null) {
    return;
  }
  await exec("/usr/bin/open", ["-b", "com.tinyspeck.slackmacgap", url]).catch(
    () => shell.openExternal(url)
  );
};
