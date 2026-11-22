import { join } from "node:path";
import { Avatar, Style } from "@dicebear/core";
import notionists from "@dicebear/styles/notionists.json" with { type: "json" };
import { charlie, contacts, team } from "./story";

const OPTIONS = {
  backgroundColor: ["ececed"],
  inkColor: ["3b3d42"],
  paperColor: ["fafafa"],
};

const style = new Style(notionists);

export const PUBLIC_DIR = join(import.meta.dir, "../../../apps/web/public");

export const avatarPeople = [charlie, ...Object.values(team), ...contacts];

export const renderAvatar = (seed: string) =>
  new Avatar(style, { seed, ...OPTIONS }).toString();
