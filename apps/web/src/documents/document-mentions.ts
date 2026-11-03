const MEMBER_MENTION =
  /<@([UW][A-Z0-9]+)(?:\|[^>]*)?>|!\[[^\]]*\]\(@([UW][A-Z0-9]+)\)/g;

export const mentionedMemberIds = (markdown: string): readonly string[] => [
  ...new Set(
    [...markdown.matchAll(MEMBER_MENTION)].flatMap((match) => {
      const id = match[1] ?? match[2];
      return id === undefined ? [] : [id];
    })
  ),
];
