import {
  type SlackSegment,
  slackSegments,
} from "@avazal/ledger/sources/slack/mapping/text-signals";
import { shortcodeText } from "@avazal/search/text/emoji";

const WRITTEN = /(?<=^|\s)@[\p{L}\d](?:[\p{L}\d._-]*[\p{L}\d])?/gu;

const written = (text: string): SlackSegment[] => {
  const segments: SlackSegment[] = [];
  let from = 0;
  for (const match of text.matchAll(WRITTEN)) {
    segments.push(
      { mention: false, text: text.slice(from, match.index) },
      { mention: true, text: match[0] }
    );
    from = match.index + match[0].length;
  }
  segments.push({ mention: false, text: text.slice(from) });
  return segments.filter((segment) => segment.text !== "");
};

export const messageSegments = (text: string) =>
  slackSegments(text, () => undefined).flatMap((segment) =>
    segment.mention ? [segment] : written(shortcodeText(segment.text))
  );

export const plainMessage = (text: string) =>
  messageSegments(text)
    .map((segment) => segment.text)
    .join("");
