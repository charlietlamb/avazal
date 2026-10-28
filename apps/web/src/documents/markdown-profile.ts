const FRONTMATTER = /^(?:\uFEFF)?(?:---|\+\+\+)\s*\r?\n/;
const RAW_HTML = /<!--[\s\S]*?-->|<\/?[a-z][^>]*>/i;
const SLACK_TOKEN = /<(?:@|#|!)[^>]+>/;
const CUSTOM_SYNTAX = /(?:^|\n)(?:\[\^[^\]]+\]:|:::{1,}|\$\$)|\[\^[^\]]+\]/;

export const richEditingIssue = (markdown: string): string | null => {
  if (FRONTMATTER.test(markdown)) {
    return "This document has frontmatter. Use Markdown to preserve it.";
  }
  if (
    RAW_HTML.test(markdown) ||
    SLACK_TOKEN.test(markdown) ||
    CUSTOM_SYNTAX.test(markdown)
  ) {
    return "This document contains embedded content. Use Markdown to preserve it.";
  }
  return null;
};
