export function ReaderSubject({ subject }: { readonly subject: string }) {
  return (
    <h1
      className="mb-5 text-balance font-semibold text-ink text-subject leading-7 [overflow-wrap:anywhere]"
      data-design="subject"
    >
      {subject || "(no subject)"}
    </h1>
  );
}
