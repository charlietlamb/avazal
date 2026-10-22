import { readFileSync } from "node:fs";

export interface Artboard {
  readonly caret?: boolean;
  readonly id: string | null;
  readonly name: string;
  readonly reason?: string;
  readonly skipped?: boolean;
  readonly slug: string;
  readonly url: string;
}

export interface SpecBox {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export type SpecStyles = Readonly<Record<string, string>>;

export interface SpecElement {
  readonly box: SpecBox;
  readonly index: number;
  readonly key: string;
  readonly styles: SpecStyles;
}

export interface Spec {
  readonly artboard: string;
  readonly elements: readonly SpecElement[];
  readonly height: number;
  readonly url: string;
  readonly width: number;
}

const DESIGN_DIR = new URL("./", import.meta.url).pathname;

export const readArtboards = (): Artboard[] =>
  JSON.parse(
    readFileSync(new URL("./artboards.json", import.meta.url), "utf8")
  ) as Artboard[];

export const specPath = (slug: string): string => `${DESIGN_DIR}${slug}.json`;

export const referencePath = (slug: string): string =>
  `${DESIGN_DIR}${slug}@2x.png`;

export const readSpec = (slug: string): Spec =>
  JSON.parse(readFileSync(specPath(slug), "utf8")) as Spec;
