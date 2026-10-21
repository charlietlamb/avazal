import { PlainText } from "@/components/mail/plain-text";
import { textBlocks } from "@/mail/text-blocks";

export function TextBlocks({ text }: { readonly text: string }) {
  return (
    <div className="flex flex-col gap-3">
      {textBlocks(text).map((block, index) =>
        block.kind === "list" ? (
          <div className="flex flex-col gap-0.5 pl-1" key={`list:${index}`}>
            {block.items.map((item, line) => (
              <div key={`${line}:${item}`}>
                <PlainText text={item} />
              </div>
            ))}
          </div>
        ) : (
          <div key={`paragraph:${index}`}>
            <PlainText text={block.text} />
          </div>
        )
      )}
    </div>
  );
}
