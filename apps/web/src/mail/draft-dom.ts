import type { Gap } from "@avazal/schema/mail-ai";
import type { DraftSegment } from "@/mail/draft-body";

const GAP_ATTRIBUTE = "data-gap-id";

export const gapAttributes = (id: number) => ({ [GAP_ATTRIBUTE]: String(id) });

const gapIdOf = (element: Element) => {
  const raw = element.getAttribute(GAP_ATTRIBUTE);
  return raw === null ? null : Number(raw);
};

const nodeText = (node: Node): string => {
  if (node.nodeName === "BR") {
    return "\n";
  }
  const inner = [...node.childNodes].map(nodeText).join("");
  return node.nodeName === "DIV" ? `\n${inner}` : (node.textContent ?? inner);
};

const appendText = (segments: DraftSegment[], text: string) => {
  const last = segments.at(-1);
  if (last?.kind === "text") {
    segments[segments.length - 1] = { kind: "text", text: last.text + text };
    return;
  }
  segments.push({ kind: "text", text });
};

export const readSegments = (
  root: HTMLElement,
  gaps: readonly Gap[]
): readonly DraftSegment[] => {
  const byId = new Map(gaps.map((gap) => [gap.id, gap]));
  const segments: DraftSegment[] = [];
  for (const node of root.childNodes) {
    const gap =
      node instanceof Element ? byId.get(gapIdOf(node) ?? Number.NaN) : null;
    if (gap && node instanceof Element) {
      const value = node.querySelector("input")?.value ?? "";
      segments.push({ kind: "gap", gap, value });
    } else {
      appendText(segments, nodeText(node));
    }
  }
  return segments;
};

const gapInput = (root: HTMLElement, id: number) =>
  root.querySelector<HTMLInputElement>(`[${GAP_ATTRIBUTE}="${id}"] input`);

export const focusGap = (root: HTMLElement, id: number) => {
  const input = gapInput(root, id);
  input?.focus();
  input?.select();
};

export const focusedGap = (root: HTMLElement): number | null => {
  const active = root.ownerDocument.activeElement;
  const chip = active?.closest(`[${GAP_ATTRIBUTE}]`);
  return chip && root.contains(chip) ? gapIdOf(chip) : null;
};
