import { type DefaultTreeAdapterTypes, parseFragment } from "parse5";
import { Fragment, type ReactNode } from "react";

type Element = DefaultTreeAdapterTypes.Element;
type Child = DefaultTreeAdapterTypes.ChildNode;

const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const SOCKET_ASSETS = "https://github-app-statics.socket.dev";
const TABLE_START = /^\s*<table[\s>]/i;

const attr = (element: Element, name: string) =>
  element.attrs.find((attribute) => attribute.name === name)?.value;

const webUrl = (value: string | undefined) => {
  const url = value ? URL.parse(value) : null;
  return url &&
    (url.protocol === "https:" || url.protocol === "http:") &&
    !(url.username || url.password)
    ? url
    : null;
};

const isBlankText = (node: Child) => "value" in node && !node.value.trim();

const renderChildren = (nodes: readonly Child[]) =>
  nodes.map((child, index) => (
    <Fragment key={index}>{renderNode(child)}</Fragment>
  ));

const tableChildrenOf = (element: Element) =>
  renderChildren(element.childNodes.filter((child) => !isBlankText(child)));

function renderNode(node: Child): ReactNode {
  if ("value" in node) {
    return node.value;
  }
  if (!("tagName" in node) || node.namespaceURI !== HTML_NAMESPACE) {
    return null;
  }

  switch (node.tagName) {
    case "thead":
    case "tbody":
    case "tfoot":
    case "tr": {
      const Tag = node.tagName;
      return <Tag>{tableChildrenOf(node)}</Tag>;
    }
    case "strong":
    case "em":
    case "code": {
      const Tag = node.tagName;
      return <Tag>{renderChildren(node.childNodes)}</Tag>;
    }
    case "th":
      return (
        <th className="whitespace-nowrap border-border border-b px-2 py-1 font-medium text-ink">
          {renderChildren(node.childNodes)}
        </th>
      );
    case "td":
      return (
        <td className="max-w-48 border-border-subtle border-b px-2 py-1">
          {renderChildren(node.childNodes)}
        </td>
      );
    case "br":
      return <br />;
    case "a": {
      const href = webUrl(attr(node, "href"));
      return href ? (
        <a
          className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
          href={href.href}
          rel="noreferrer noopener"
          target="_blank"
        >
          {renderChildren(node.childNodes)}
        </a>
      ) : (
        renderChildren(node.childNodes)
      );
    }
    case "img": {
      const src = webUrl(attr(node, "src"));
      const alt = attr(node, "alt") ?? "";
      return src?.origin === SOCKET_ASSETS ? (
        <img
          alt={alt}
          className="inline-block size-5"
          height={20}
          referrerPolicy="no-referrer"
          src={src.href}
          title={attr(node, "title")}
          width={20}
        />
      ) : (
        alt
      );
    }
    default:
      return null;
  }
}

export function renderGitHubCommentTable(html: string): ReactNode {
  if (!TABLE_START.test(html)) {
    return null;
  }
  const nodes = parseFragment(html).childNodes.filter(
    (node) => !("data" in node || isBlankText(node))
  );
  const table = nodes[0];
  if (
    nodes.length !== 1 ||
    !table ||
    !("tagName" in table) ||
    table.tagName !== "table"
  ) {
    return null;
  }
  return (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <table className="w-max min-w-full border-collapse text-center text-xs">
        {tableChildrenOf(table)}
      </table>
    </div>
  );
}
