export const visualLines = (root: Element) => {
  interface Glyph {
    readonly bottom: number;
    readonly left: number;
    readonly pitch: number;
    readonly right: number;
    readonly text: string;
    readonly top: number;
  }
  interface Line {
    bottom: number;
    readonly glyphs: Glyph[];
    readonly pitch: number;
    top: number;
  }
  const styleOf = (node: Node) => {
    const parent = node.parentElement;
    return parent === null
      ? undefined
      : parent.ownerDocument.defaultView?.getComputedStyle(parent);
  };
  const pitchOf = (style: CSSStyleDeclaration) => {
    const lineHeight = Number.parseFloat(style.lineHeight);
    return Number.isFinite(lineHeight)
      ? lineHeight
      : Number.parseFloat(style.fontSize) * 1.2;
  };
  const document = root.ownerDocument;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const glyphs: Glyph[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    const style = styleOf(node);
    if (
      text.trim() === "" ||
      style === undefined ||
      style.visibility === "hidden" ||
      style.display === "none"
    ) {
      continue;
    }
    const pitch = pitchOf(style);
    let index = 0;
    for (const char of text) {
      range.setStart(node, index);
      range.setEnd(node, index + char.length);
      index += char.length;
      const rect = [...range.getClientRects()].find(
        (candidate) => candidate.width > 0 || char.trim() !== ""
      );
      if (rect !== undefined && rect.height > 0) {
        glyphs.push({
          text: char === "\n" ? " " : char,
          pitch,
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
        });
      }
    }
  }
  const lines: Line[] = [];
  for (const glyph of glyphs) {
    const line = lines.at(-1);
    const middle = (glyph.top + glyph.bottom) / 2;
    if (line !== undefined && middle > line.top && middle < line.bottom) {
      line.glyphs.push(glyph);
      line.top = Math.min(line.top, glyph.top);
      line.bottom = Math.max(line.bottom, glyph.bottom);
    } else {
      lines.push({
        top: glyph.top,
        bottom: glyph.bottom,
        pitch: glyph.pitch,
        glyphs: [glyph],
      });
    }
  }
  const lineText = (line: Line) => {
    let out = "";
    let previous: Glyph | undefined;
    for (const glyph of line.glyphs) {
      const gap =
        previous === undefined
          ? 0
          : Math.max(glyph.left - previous.right, previous.left - glyph.right);
      if (
        previous !== undefined &&
        gap > 3 &&
        !out.endsWith(" ") &&
        glyph.text !== " "
      ) {
        out += " ";
      }
      out += glyph.text;
      previous = glyph;
    }
    return out.trimEnd();
  };
  const out: string[] = [];
  lines.forEach((line, index) => {
    const previous = lines[index - 1];
    if (previous !== undefined) {
      const blank = Math.min(
        3,
        Math.round(
          (line.top - previous.top) / Math.max(previous.pitch, 1) - 0.9
        )
      );
      for (let count = 0; count < blank; count++) {
        out.push("");
      }
    }
    out.push(lineText(line));
  });
  return out.join("\n").trim();
};
