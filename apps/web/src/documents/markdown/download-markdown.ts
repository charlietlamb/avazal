import { saveBlob } from "@/lib/storage/save-blob";

export const downloadMarkdown = (name: string, markdown: string) =>
  saveBlob(
    new Blob([markdown], { type: "text/markdown" }),
    name.endsWith(".md") ? name : `${name}.md`
  );
