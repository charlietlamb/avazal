export const downloadMarkdown = (name: string, markdown: string) => {
  const url = URL.createObjectURL(
    new Blob([markdown], { type: "text/markdown" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name.endsWith(".md") ? name : `${name}.md`;
  link.click();
  URL.revokeObjectURL(url);
};
