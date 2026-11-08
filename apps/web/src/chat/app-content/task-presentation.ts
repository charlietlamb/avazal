import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { AppTask } from "./app-content";

const READ_PATH = /^Read\s+((?:~\/|\/|[\w.-]+\/)\S+)$/;
const code = (text: string, language?: string): RichText => ({
  blocks: [
    {
      _tag: "Code",
      inlines: [{ _tag: "Text", text }],
      ...(language ? { language } : {}),
    },
  ],
});

export function taskPresentation(task: AppTask) {
  if (task.title.startsWith("$ ")) {
    const details = task.details ?? code(task.title.slice(2), "bash");
    const plain = details.blocks.every(
      (block) =>
        block._tag === "Section" &&
        block.inlines.every(
          (inline) => inline._tag === "Text" && inline.style === undefined
        )
    );
    return {
      title: "Run command",
      details: plain ? code(plainText(details), "bash") : details,
    };
  }
  const path = READ_PATH.exec(task.title)?.[1];
  if (path) {
    return {
      title: `Read ${path.split("/").at(-1)}`,
      details: {
        blocks: [...code(path).blocks, ...(task.details?.blocks ?? [])],
      },
    };
  }
  return { title: task.title, details: task.details };
}
