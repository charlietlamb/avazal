import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { useLogChainFocus } from "@/ledger/features/log/log-chain-focus";
import {
  refLabel,
  suggestedTarget,
  suggestedTitle,
} from "@/ledger/features/log/ref-label";
import { SuggestedDot } from "@/ledger/features/suggestions/suggested-dot";

function LogRefLabel({
  focused = false,
  label,
}: {
  readonly focused?: boolean;
  readonly label: string;
}) {
  return (
    <>
      <Icon className="text-icon" glyph={refLinkGlyph} size={12} />
      <TruncatedText
        className={cn(
          "font-medium text-xs/4 transition-colors duration-reveal ease-out",
          focused ? "text-ink" : "text-ink-muted"
        )}
      >
        {label}
      </TruncatedText>
    </>
  );
}

function LogRefSuggested({
  label,
  title,
}: {
  readonly label: string;
  readonly title: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={title}>
      <SuggestedDot />
      <span className="min-w-0 truncate text-ink-faint text-xs/4">{label}</span>
    </span>
  );
}

function LogRefContent({ event }: { readonly event: EventView }) {
  const chainFocus = useLogChainFocus();
  if (chainFocus && event.chain) {
    return (
      <LogRefLabel
        focused={chainFocus.focused === event.chain.id}
        label={event.chain.key}
      />
    );
  }
  const ref = event.refs[0];
  if (ref) {
    return <LogRefLabel label={refLabel(ref.to)} />;
  }
  const suggestion = event.suggestions?.[0];
  return suggestion ? (
    <LogRefSuggested
      label={refLabel(suggestedTarget(event, suggestion))}
      title={suggestedTitle(suggestion)}
    />
  ) : null;
}

export function LogRef({ event }: { readonly event: EventView }) {
  return (
    <div className="flex w-37.5 shrink-0 items-center justify-end gap-1.5 max-sm:h-4.5 max-sm:w-auto max-sm:max-w-24 max-sm:pl-2">
      <LogRefContent event={event} />
    </div>
  );
}
