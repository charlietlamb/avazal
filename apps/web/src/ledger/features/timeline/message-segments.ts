export interface MessageSegment {
  readonly mention: boolean;
  readonly text: string;
}

const MENTION =
  /<@([UW][A-Z0-9]+)(?:\|([^>]+))?>|(?<=^|\s)@[\p{L}\d][\p{L}\d._-]*/gu;

const plain = (text: string): MessageSegment[] =>
  text === "" ? [] : [{ mention: false, text }];

export const messageSegments = (text: string): MessageSegment[] => {
  const segments: MessageSegment[] = [];
  let from = 0;
  for (const match of text.matchAll(MENTION)) {
    const [whole, id, label] = match;
    segments.push(...plain(text.slice(from, match.index)), {
      mention: true,
      text: id === undefined ? whole : `@${label ?? id}`,
    });
    from = match.index + whole.length;
  }
  return [...segments, ...plain(text.slice(from))];
};
