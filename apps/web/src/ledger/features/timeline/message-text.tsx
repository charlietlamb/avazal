import { messageSegments } from "@/ledger/features/timeline/message-segments";

export function MessageText({ text }: { readonly text: string }) {
  return messageSegments(text).map((segment, index) => (
    <span
      className={segment.mention ? "font-medium text-attention" : undefined}
      key={`${index}:${segment.text}`}
    >
      {segment.text}
    </span>
  ));
}
