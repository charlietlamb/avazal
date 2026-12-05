const LINE = "whitespace-pre font-mono text-code-plain text-xs/5";

const HEADERS = [
  "webhook-id: $ID",
  "webhook-timestamp: $TIMESTAMP",
  "webhook-signature: v1,$SIGNATURE",
] as const;

export function WebhookSample({ url }: { readonly url: string }) {
  const lines = [
    <div className={LINE} key="url">
      <span className="text-code-keyword">curl</span>
      {` -X POST ${url} \\`}
    </div>,
    ...HEADERS.map((header) => (
      <div className={LINE} key={header}>
        {"  "}-H <span className="text-code-string">"{header}"</span> \
      </div>
    )),
    <div className={LINE} key="body">
      {"  "}-d <span className="text-code-string">"$BODY"</span>
    </div>,
  ];
  return (
    <div className="mt-2.5 flex flex-col rounded-md bg-alpha-4 px-3.5 py-3 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
      <div className="flex gap-4">
        <div className="flex w-3 shrink-0 flex-col text-right font-mono text-ink-subtle text-xs/5">
          {lines.map((line, index) => (
            <div key={line.key}>{index + 1}</div>
          ))}
        </div>
        <div className="flex min-w-0 shrink grow basis-0 flex-col overflow-x-auto">
          {lines}
        </div>
      </div>
    </div>
  );
}
