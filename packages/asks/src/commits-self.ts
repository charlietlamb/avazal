const FENCED_CODE = /```[\s\S]*?(?:```|$)/g;
const BLOCK_QUOTE = /^[ \t]*(?:>|&gt;){3}[\s\S]*/m;
const COMMITMENT =
  /^(?:<@[A-Z0-9]+>[:,]?\s+)*(?:i(?:['’]ll|\s+will|\s+promise\s+to)|will)\s+(?:add|book|build|call|check|deploy|email|file|fix|follow\s+up|handle|investigate|look|merge|open|ping|post|publish|reply|review|run|send|share|ship|take|test|update|write)\s+(.+)/i;
const HEDGE = /\b(?:depending|hopefully|if|maybe|perhaps|probably|unless)\b/i;
const ACTION_DETAIL = /[\p{L}\p{N}]/u;

export const commitsSelf = (message: string): boolean =>
  message
    .replace(FENCED_CODE, " ")
    .replace(BLOCK_QUOTE, "")
    .split("\n")
    .some((line) => {
      const text = line.trim();
      const detail = COMMITMENT.exec(text)?.[1];
      return (
        detail !== undefined &&
        ACTION_DETAIL.test(detail) &&
        !text.includes("?") &&
        !HEDGE.test(detail)
      );
    });
