import type { Member } from "@avazal/schema/chat/chat";

const DENSITY = 2;

type AvatarFields = Pick<Member, "avatarImages" | "avatarUrl">;

export const avatarSource = (
  member: AvatarFields,
  width: number
): string | null => {
  const images = member.avatarImages.toSorted((a, b) => a.width - b.width);
  const covering = images.find((image) => image.width >= width * DENSITY);
  return covering?.url ?? images.at(-1)?.url ?? member.avatarUrl;
};
