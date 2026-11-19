import type { CaptainAvatar } from "@avazal/schema/agents/runs/harness";
import type { CapyCaptains } from "./capy-frames";

const CAPY_WEB = "https://capy.ai";

type CapyAvatar = (typeof CapyCaptains.Type)["items"][number]["avatar"];

const pictureOf = ({ kind, value, image }: CapyAvatar) => {
  if (image !== undefined) {
    return new URL(image, CAPY_WEB).href;
  }
  return kind === "preset"
    ? new URL(`/avatars/${encodeURIComponent(value)}.png`, CAPY_WEB).href
    : null;
};

export const captainAvatar = (avatar: CapyAvatar): CaptainAvatar => {
  const picture = pictureOf(avatar);
  return {
    background: avatar.background,
    emoji: picture === null && avatar.kind === "emoji" ? avatar.value : null,
    picture,
  };
};
