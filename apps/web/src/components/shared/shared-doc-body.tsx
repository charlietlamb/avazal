import { ago } from "@avazal/ui/lib/time/time-label";
import { useNow } from "@/agents/use-now";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import type { SharedDocObject } from "@/components/shared/shared-api";
import { SharedDocCheck } from "@/components/shared/shared-doc-check";
import {
  type DocProse,
  groupBlocks,
} from "@/components/shared/shared-doc-groups";
import { speakerOf } from "@/components/shared/shared-speaker";

function DocProseBlock({ block }: { readonly block: DocProse }) {
  return block._tag === "Heading" ? (
    <h3 className="pt-2 font-semibold text-ink text-lg leading-6.5">
      {block.text}
    </h3>
  ) : (
    <p className="text-ink-body text-title leading-6">{block.text}</p>
  );
}

export function SharedDocBody({ doc }: { readonly doc: SharedDocObject }) {
  const now = useNow();
  return (
    <article
      className="mx-auto flex w-full max-w-170 flex-col gap-3.5 pt-12 pb-14"
      data-design="shared-doc"
    >
      <h2 className="font-bold text-[28px] text-ink leading-8.5 tracking-[-0.01em]">
        {doc.title}
      </h2>
      <div className="flex items-center gap-2">
        <ChatAvatar size="row" speaker={speakerOf(doc.authorName)} />
        <span className="truncate text-ink-faint text-label leading-4.5">
          {doc.authorName} · Edited {ago(doc.editedAt, now)}
        </span>
      </div>
      {groupBlocks(doc.blocks).map((group, index) =>
        group._tag === "Prose" ? (
          <div className="flex flex-col gap-3 pt-3.5" key={`prose-${index}`}>
            {group.blocks.map((block, at) => (
              <DocProseBlock block={block} key={`${block._tag}-${at}`} />
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-1.5" key={`checks-${index}`}>
            {group.checks.map((check, at) => (
              <SharedDocCheck check={check} key={`check-${at}`} />
            ))}
          </ul>
        )
      )}
    </article>
  );
}
