import { CodeBlock } from "@avazal/ui/components/code/code-block";
import { QuoteBar } from "@avazal/ui/components/quote-bar";
import { Marked, type Token, type Tokens } from "marked";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  use,
  useMemo,
} from "react";

const markdown = new Marked({ gfm: true, breaks: true });
const SAFE_HREF = /^(https?:|mailto:)/i;
const HEADINGS = [
  ["h3", "text-base"],
  ["h4", "text-sm"],
  ["h5", "text-label"],
] as const;

type CodeRenderer = ComponentType<{ readonly text: string }>;
type HtmlBlockRenderer = (html: string) => ReactNode;

export function InlineCode({ text }: { readonly text: string }) {
  return (
    <code className="rounded-xs bg-chip px-1 font-mono text-[0.92em] text-ink">
      {text}
    </code>
  );
}

const CodeContext = createContext<CodeRenderer>(InlineCode);
const HtmlBlockContext = createContext<HtmlBlockRenderer | undefined>(
  undefined
);

function CodeSpan({ text }: { readonly text: string }) {
  const Code = use(CodeContext);
  return <Code text={text} />;
}

function Inlines({ tokens }: { readonly tokens: readonly Token[] }) {
  return tokens.map((token, index) => (
    <InlineToken key={`${token.type}:${index}`} token={token} />
  ));
}

function InlineToken({ token }: { readonly token: Token }): ReactNode {
  switch (token.type) {
    case "strong":
      return (
        <strong className="font-semibold text-ink">
          <Inlines tokens={token.tokens ?? []} />
        </strong>
      );
    case "em":
      return (
        <em>
          <Inlines tokens={token.tokens ?? []} />
        </em>
      );
    case "del":
      return (
        <del>
          <Inlines tokens={token.tokens ?? []} />
        </del>
      );
    case "codespan":
      return <CodeSpan text={token.text} />;
    case "br":
      return <br />;
    case "link":
      return SAFE_HREF.test(token.href) ? (
        <a
          className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
          href={token.href}
          rel="noreferrer noopener"
          target="_blank"
        >
          <Inlines tokens={token.tokens ?? []} />
        </a>
      ) : (
        <Inlines tokens={token.tokens ?? []} />
      );
    case "text":
      return token.tokens === undefined ? (
        token.text
      ) : (
        <Inlines tokens={token.tokens} />
      );
    case "escape":
      return token.text;
    default:
      return token.raw;
  }
}

function Blocks({
  tail,
  tokens,
}: {
  readonly tail?: ReactNode;
  readonly tokens: readonly Token[];
}) {
  const blocks = tokens.filter((token) => token.type !== "space");
  return blocks.map((token, index) => (
    <Block
      key={`${token.type}:${index}`}
      tail={index === blocks.length - 1 ? tail : undefined}
      token={token}
    />
  ));
}

function Block({
  tail,
  token,
}: {
  readonly tail?: ReactNode;
  readonly token: Token;
}): ReactNode {
  const renderHtmlBlock = use(HtmlBlockContext);
  if (token.type === "html" && token.block) {
    const block = renderHtmlBlock?.(token.raw);
    if (block != null) {
      return (
        <>
          {block}
          {tail}
        </>
      );
    }
  }
  switch (token.type) {
    case "heading": {
      const [Tag, size] = HEADINGS[Math.min(token.depth, 3) - 1] ?? HEADINGS[2];
      return (
        <Tag className={`font-semibold text-ink ${size}`}>
          <Inlines tokens={token.tokens ?? []} />
          {tail}
        </Tag>
      );
    }
    case "code":
      return (
        <>
          <CodeBlock
            className="w-full"
            code={token.text}
            language={token.lang === "" ? null : (token.lang ?? null)}
          />
          {tail}
        </>
      );
    case "blockquote":
      return (
        <blockquote className="flex gap-3 py-0.5 text-ink-muted">
          <QuoteBar />
          <div className="flex min-w-0 flex-col gap-2.5">
            <Blocks tail={tail} tokens={token.tokens ?? []} />
          </div>
        </blockquote>
      );
    case "list": {
      const Tag = token.ordered ? "ol" : "ul";
      return (
        <Tag
          className={
            token.ordered
              ? "list-decimal pl-5 marker:text-ink-faint"
              : "list-disc pl-5 marker:text-ink-faint"
          }
          start={token.ordered && token.start !== "" ? token.start : undefined}
        >
          {token.items.map((item: Tokens.ListItem, index: number) => (
            <li className="pl-1 [&>p]:inline" key={`item:${index}`}>
              <Blocks
                tail={index === token.items.length - 1 ? tail : undefined}
                tokens={item.tokens ?? []}
              />
            </li>
          ))}
        </Tag>
      );
    }
    case "table":
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {token.header.map((cell: Tokens.TableCell, index: number) => (
                  <th
                    className="border-border border-b px-2 py-1 text-left font-medium text-ink"
                    key={`th:${index}`}
                  >
                    <Inlines tokens={cell.tokens} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {token.rows.map((row: Tokens.TableCell[], at: number) => (
                <tr key={`tr:${at}`}>
                  {row.map((cell, index) => (
                    <td
                      className="border-border-subtle border-b px-2 py-1"
                      key={`td:${index}`}
                    >
                      <Inlines tokens={cell.tokens} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "hr":
      return <hr className="border-border" />;
    case "paragraph":
    case "text":
      return (
        <p className="whitespace-pre-wrap break-words">
          <Inlines tokens={token.tokens ?? []} />
          {tail}
        </p>
      );
    default:
      return (
        <p className="whitespace-pre-wrap break-words">
          {token.raw}
          {tail}
        </p>
      );
  }
}

export function Markdown({
  code = InlineCode,
  renderHtmlBlock,
  tail,
  text,
}: {
  readonly code?: CodeRenderer;
  readonly renderHtmlBlock?: HtmlBlockRenderer;
  readonly tail?: ReactNode;
  readonly text: string;
}) {
  const tokens = useMemo(() => markdown.lexer(text), [text]);
  return (
    <CodeContext value={code}>
      <HtmlBlockContext value={renderHtmlBlock}>
        <Blocks tail={tail} tokens={tokens} />
      </HtmlBlockContext>
    </CodeContext>
  );
}
