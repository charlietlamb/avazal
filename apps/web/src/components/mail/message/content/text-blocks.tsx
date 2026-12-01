import { PlainText } from "@/components/mail/message/content/plain-text";
import { textBlocks } from "@/mail/email/text/text-blocks";

const blankLines = (count: number) => "\n".repeat(count);

export function TextBlocks({ text }: { readonly text: string }) {
  return (
    <div className="flex flex-col gap-2.5 whitespace-pre-wrap">
      {textBlocks(text).map((block, index) =>
        block.kind === "list" ? (
          <div className="flex flex-col gap-0.5 pl-1" key={`list:${index}`}>
            {blankLines(block.blankLines)}
            {block.items.map((item, line) => (
              <div key={`${line}:${item}`}>
                <PlainText text={item} />
              </div>
            ))}
          </div>
        ) : (
          <p key={`paragraph:${index}`}>
            {blankLines(block.blankLines)}
            <PlainText text={block.text} />
          </p>
        )
      )}
    </div>
  );
}
