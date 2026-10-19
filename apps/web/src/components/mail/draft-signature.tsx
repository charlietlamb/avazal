export function DraftSignature({
  signature,
}: {
  readonly signature: string | null;
}) {
  const text = signature?.trim();
  if (!text) {
    return null;
  }
  return (
    <p
      className="mt-3 whitespace-pre-line text-[13px] text-ink-faint leading-5"
      title="Your Gmail signature, added when you send"
    >
      <span className="sr-only">Signature, added when you send: </span>
      {text}
    </p>
  );
}
