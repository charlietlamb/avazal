import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { CodeBlock } from "@avazal/ui/components/code/code-block";
import { CodeText } from "@avazal/ui/components/code/code-text";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const SAMPLE = `export const fibonacci = (n: number): bigint => {
  if (!Number.isInteger(n) || n < 0) throw new Error("n must be a non-negative integer");
  let a = 0n;
  let b = 1n;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
};

export const fibonacciSequence = (count: number): bigint[] => {
  const seq: bigint[] = [];
  let a = 0n;
  let b = 1n;
  for (let i = 0; i < count; i++) {
    seq.push(a);
    [a, b] = [b, a + b];
  }
  return seq;
};

console.log(fibonacci(10)); // 55n
console.log(fibonacciSequence(10)); // [0n, 1n, 1n, 2n, 3n, 5n, 8n, 13n, 21n, 34n]`;

const PLAIN_SAMPLE = `Thanks Alec, this was really useful. You found two bugs on our side, and we're fixing both.

1. Yes, the credit pool with threshold_billing { threshold: 50 } is the supported setup, and each $50 invoice should land within a few seconds.

2. Yes, the credit pool is the native way to combine chat, generation and compute into one $50 collection.`;

const LANGUAGE = "ts";

const FLOATING = [
  {
    frame: "code-frame",
    name: "B · Gutter",
    note: "No header. Language and copy float top right; a hairline splits numbers from code.",
    text: "code-lines py-2.5 pr-16 pl-3 [&_[data-line]::before]:border-border-subtle [&_[data-line]::before]:border-r [&_[data-line]::before]:pr-3",
    bar: "opacity-100",
  },
  {
    frame: "rounded-control bg-alpha-4",
    name: "C · Quiet",
    note: "Borderless tint. Numbers and copy fade in on hover.",
    text: "code-lines px-3 py-2.5 [&_[data-line]::before]:opacity-0 [&_[data-line]::before]:transition-opacity group-hover:[&_[data-line]::before]:opacity-100",
    bar: "opacity-0 transition-opacity group-hover:opacity-100",
  },
] as const;

function Variant({
  children,
  name,
  note,
}: {
  readonly children: ReactNode;
  readonly name: string;
  readonly note: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-semibold text-ink text-sm">{name}</h2>
        <p className="text-ink-muted text-xs">{note}</p>
      </div>
      {children}
    </section>
  );
}

export function CodeBlockVariants() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-176 flex-col gap-8 bg-background p-8 text-ink-body">
      <Variant
        name="A · Header (shipped)"
        note="Hairline header with language and copy; muted line numbers below."
      >
        <CodeBlock code={SAMPLE} language={LANGUAGE} />
      </Variant>
      <Variant
        name="A · Plain text"
        note="Untagged or text blocks drop line numbers; only code gets them."
      >
        <CodeBlock code={PLAIN_SAMPLE} language={null} />
      </Variant>
      {FLOATING.map((variant) => (
        <Variant key={variant.name} name={variant.name} note={variant.note}>
          <div className={cn("group relative max-w-full", variant.frame)}>
            <div
              className={cn(
                "absolute top-1.5 right-1.5 flex items-center gap-1",
                variant.bar
              )}
            >
              <span className="font-mono text-2xs text-ink-subtle">
                {LANGUAGE}
              </span>
              <CopyButton label="Copy code" size="inline" value={SAMPLE} />
            </div>
            <CodeText
              className={variant.text}
              code={SAMPLE}
              language={LANGUAGE}
            />
          </div>
        </Variant>
      ))}
    </main>
  );
}
