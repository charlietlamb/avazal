import type { claudeUnfurl } from "@/chat/app-content/claude-unfurl";
import { AgentMark } from "@/components/agents/agent-mark";
import { BlockButtonStyle } from "@/components/chat/blocks/block-button-style";
import { ActionsBlock } from "@/components/chat/blocks/layout/actions-block";
import { LinkInline } from "@/components/chat/rich/links/link-inline";
import { RichTextContext } from "@/components/chat/rich/rich-text-context";

const HEADER_TEXT = { state: { jumbo: false, links: "text" } } as const;

const SLACK_HOST = /(?:^|\.)slack\.com$/;
const SLACK_ACTION_LABEL = /^(?:[.·•]{3}|[⋯…]|Open in Slack)$/i;

export function ClaudeUnfurlCard({
  unfurl: { card, title, source },
}: {
  readonly unfurl: NonNullable<ReturnType<typeof claudeUnfurl>>;
}) {
  const controls = card.controls.filter((control) => {
    if (
      control.kind !== "button" ||
      control.button.url === null ||
      !SLACK_ACTION_LABEL.test(control.button.label.trim()) ||
      !URL.canParse(control.button.url)
    ) {
      return true;
    }
    const url = new URL(control.button.url);
    return url.protocol !== "slack:" && !SLACK_HOST.test(url.hostname);
  });
  return (
    <div
      className="flex min-w-0 max-w-140 flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border-subtle p-2.5"
      data-rich-card=""
    >
      <div className="flex min-w-0 flex-[1_1_11rem] items-center gap-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-control bg-alpha-4">
          {card.icon ? (
            <img
              alt={card.icon.alt}
              className="size-4 rounded-xs object-contain"
              height={16}
              src={card.icon.url}
              width={16}
            />
          ) : (
            <AgentMark harness="claude" />
          )}
        </span>
        <RichTextContext value={HEADER_TEXT}>
          <div className="min-w-0">
            <div className="wrap-anywhere font-medium text-ink text-sm leading-5">
              <LinkInline inline={title.link} />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 text-ink-muted text-xs leading-4">
              <LinkInline inline={source.link} />
              <span>· {title.url.hostname}</span>
            </div>
          </div>
        </RichTextContext>
      </div>
      {controls.length === 0 ? null : (
        <BlockButtonStyle value="unfurl">
          <ActionsBlock block={{ kind: "actions", controls }} id="block:0" />
        </BlockButtonStyle>
      )}
    </div>
  );
}
