import type { IdentityJoin } from "../../schema/people-list";
import type { Members } from "../../schema/settings";

const GITHUB_USER = /^github:user:([\w-]+)$/;

export const githubImage = (actor: string) => {
  const login = GITHUB_USER.exec(actor)?.[1];
  return login && `https://github.com/${login}.png?size=64`;
};

export const withLinkedImages = (
  members: Members,
  joins: readonly IdentityJoin[]
): Members => {
  const images = new Map<string, string>();
  for (const join of joins) {
    const image = join.applied ? githubImage(join.actor) : undefined;
    if (image && !images.has(join.personId)) {
      images.set(join.personId, image);
    }
  }
  return {
    items: members.items.map((member) => {
      const image = images.get(member.personId) ?? member.image;
      return image ? { ...member, image } : member;
    }),
  };
};
