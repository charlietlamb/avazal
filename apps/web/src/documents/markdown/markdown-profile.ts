import { hasStrayFence, withoutCode } from "@avazal/slack/canvas/canvas-fences";
import { SLACK_TOKEN } from "@avazal/slack/canvas/canvas-tokens";

const FRONTMATTER = /^(?:\uFEFF)?(?:---|\+\+\+)\s*\r?\n/;
const RAW_HTML = /<!--[\s\S]*?-->|<\/?[a-z][^>]*>/i;
const UNKNOWN_SLACK_TOKEN = /<(?:@|#|!)[^>]+>/;
const CUSTOM_SYNTAX = /(?:^|\n)(?:\[\^[^\]]+\]:|\$\$)|\[\^[^\]]+\]/;

export const richEditingIssue = (markdown: string): string | null => {
  if (FRONTMATTER.test(markdown)) {
    return "This document has frontmatter. Use Markdown to preserve it.";
  }
  const source = withoutCode(markdown).replace(SLACK_TOKEN, "");
  if (
    RAW_HTML.test(source) ||
    UNKNOWN_SLACK_TOKEN.test(source) ||
    CUSTOM_SYNTAX.test(source) ||
    hasStrayFence(source)
  ) {
    return "This document contains embedded content. Use Markdown to preserve it.";
  }
  return null;
};
