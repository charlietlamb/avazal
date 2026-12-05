const PAYLOAD = `'{"event":"ticket.opened","requester":{"email":"jo@acme.com"}}'`;

const LINE = "whitespace-pre font-mono text-code-plain text-xs/5";

export function WebhookSample({ url }: { readonly url: string }) {
  return (
    <div className="mt-2.5 flex flex-col overflow-x-auto rounded-md bg-alpha-4 px-3.5 py-3 shadow-[inset_0_0_0_0.5px_var(--color-border)]">
      <div className="flex gap-4">
        <div className="flex w-3 shrink-0 flex-col text-right font-mono text-ink-subtle text-xs/5">
          <div>1</div>
          <div>2</div>
          <div>3</div>
        </div>
        <div className="flex min-w-0 shrink grow basis-0 flex-col">
          <div className={LINE}>
            <span className="text-code-keyword">curl</span>
            {` -X POST ${url} \\`}
          </div>
          <div className={LINE}>
            {"  "}-H{" "}
            <span className="text-code-string">"X-Avazal-Signature: $SIG"</span>{" "}
            \
          </div>
          <div className={LINE}>
            {"  "}-d <span className="text-code-string">{PAYLOAD}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
