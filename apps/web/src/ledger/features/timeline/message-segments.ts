export interface MessageSegment {
  readonly mention: boolean;
  readonly text: string;
}

const MARKUP =
  /<@([UW][A-Z0-9]+)(?:\|([^>]+))?>|<!(here|channel|everyone)(?:\|[^>]*)?>|<#C[A-Z0-9]+\|([^>]+)>|<((?:https?|mailto):[^|>]+)(?:\|([^>]+))?>|(?<=^|\s)@[\p{L}\d](?:[\p{L}\d._-]*[\p{L}\d])?/gu;

const segmentOf = ([
  whole,
  user,
  label,
  broadcast,
  channel,
  url,
  title,
]: RegExpMatchArray): MessageSegment => {
  if (user !== undefined) {
    return { mention: true, text: `@${label ?? user}` };
  }
  if (broadcast !== undefined) {
    return { mention: true, text: `@${broadcast}` };
  }
  if (channel !== undefined) {
    return { mention: false, text: `#${channel}` };
  }
  if (url !== undefined) {
    return { mention: false, text: title ?? url };
  }
  return { mention: true, text: whole };
};

const join = (segments: MessageSegment[], next: MessageSegment) => {
  const previous = segments.at(-1);
  if (next.text === "") {
    return segments;
  }
  if (previous !== undefined && !(previous.mention || next.mention)) {
    return [
      ...segments.slice(0, -1),
      { mention: false, text: previous.text + next.text },
    ];
  }
  return [...segments, next];
};

export const messageSegments = (text: string): MessageSegment[] => {
  let segments: MessageSegment[] = [];
  let from = 0;
  for (const match of text.matchAll(MARKUP)) {
    segments = join(
      join(segments, { mention: false, text: text.slice(from, match.index) }),
      segmentOf(match)
    );
    from = match.index + match[0].length;
  }
  return join(segments, { mention: false, text: text.slice(from) });
};
