import { CodeBlockBar } from "@avazal/ui/components/code/code-block-bar";
import { createRoot } from "react-dom/client";

const TRAILING_NEWLINE = /\n$/;

interface CodeCopy {
  readonly destroy: () => void;
  readonly render: (code: string, language: string | null) => void;
}

export const mountCodeCopy = (host: HTMLElement): CodeCopy => {
  const root = createRoot(host);
  return {
    render: (code, language) => {
      if (language === null) {
        delete host.dataset.language;
      } else {
        host.dataset.language = language;
      }
      root.render(<CodeBlockBar code={code} language={language} />);
    },
    destroy: () => queueMicrotask(() => root.unmount()),
  };
};

export const mountReaderCodeCopies = (container: ParentNode) => {
  const copies = [
    ...container.querySelectorAll<HTMLElement>("[data-code-copy]"),
  ].map((host) => {
    const copy = mountCodeCopy(host);
    const code = host.parentElement?.querySelector("pre")?.textContent ?? "";
    copy.render(
      code.replace(TRAILING_NEWLINE, ""),
      host.dataset.language || null
    );
    return copy;
  });
  return () => {
    for (const copy of copies) {
      copy.destroy();
    }
  };
};
