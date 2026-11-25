export interface DemoFile {
  readonly key?: string;
  readonly markdown: string;
  readonly name: string;
  readonly revised?: string;
}

export interface DemoFolder {
  readonly files: readonly DemoFile[];
  readonly name: string;
}
