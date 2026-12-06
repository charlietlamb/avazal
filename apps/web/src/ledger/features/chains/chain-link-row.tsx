import { cn } from "@avazal/ui/lib/utils";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { ChainLink } from "@/ledger/features/chains/chain-links";

const ROW =
  "-mx-2 flex h-8 min-w-0 items-center gap-2 rounded-[7px] px-2 text-label/4.5 outline-none";

function ChainLinkContent({ link }: { readonly link: ChainLink }) {
  return (
    <>
      <SourceIcon kind={link.kind} size={14} />
      <TruncatedText
        className={cn(
          "grow basis-0 text-ink",
          link.mono ? "font-mono text-xs/4" : "font-medium"
        )}
      >
        {link.label}
      </TruncatedText>
      {link.detail ? (
        <TruncatedText className="max-w-28 shrink-0 text-ink-faint">
          {link.detail}
        </TruncatedText>
      ) : null}
    </>
  );
}

export function ChainLinkRow({ link }: { readonly link: ChainLink }) {
  if (!link.url) {
    return (
      <div className={ROW}>
        <ChainLinkContent link={link} />
      </div>
    );
  }
  return (
    <a
      className={cn(ROW, "hover:bg-alpha-4 focus-visible:bg-alpha-4")}
      href={link.url}
      rel="noreferrer"
      target="_blank"
    >
      <ChainLinkContent link={link} />
    </a>
  );
}
