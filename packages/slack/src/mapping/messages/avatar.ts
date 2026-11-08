import type { AvatarImage } from "@avazal/schema/chat/chat";
import type { SlackUser } from "../../schemas/user";
import { nonEmpty } from "../ids";

type Profile = SlackUser["profile"];

const SIZES = [72, 192, 512, 1024] as const;

const LARGEST = 1024;

const sized = (profile: Profile): readonly AvatarImage[] =>
  SIZES.flatMap((width) => {
    const url = nonEmpty(profile[`image_${width}`]);
    return url === null ? [] : [{ url, width }];
  });

/* Slack leaves out image_1024 when the upload is smaller than that, so the
   original then stands in for the largest size. */
const original = (profile: Profile): readonly AvatarImage[] => {
  const url = nonEmpty(profile.image_original);
  return url === null || nonEmpty(profile.image_1024) !== null
    ? []
    : [{ url, width: LARGEST }];
};

export const avatarImages = (profile: Profile): readonly AvatarImage[] => [
  ...sized(profile),
  ...original(profile),
];

export const avatarUrl = (profile: Profile): string | null =>
  nonEmpty(profile.image_192) ?? nonEmpty(profile.image_72);
