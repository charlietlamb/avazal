import { filesGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxFiles({
  files,
}: {
  readonly files: InboxDetailView["files"];
}) {
  return (
    <ul className="mt-7 flex flex-col">
      {files.map((file) => (
        <li key={`${file.name}:${file.link}`}>
          <a
            className="-mx-2 flex h-8 min-w-0 items-center gap-2 rounded-compact px-2 text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
            href={file.link}
            rel="noopener"
            target="_blank"
          >
            <Icon className="text-ink-faint" glyph={filesGlyph} size={14} />
            <TruncatedText className="grow basis-0 font-medium text-ink">
              {file.name}
            </TruncatedText>
          </a>
        </li>
      ))}
    </ul>
  );
}
