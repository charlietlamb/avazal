export function ReaderSubject({ subject }: { readonly subject: string }) {
  return (
    <h1
      className="mb-5 text-balance font-semibold text-[22px] text-ink leading-7 [overflow-wrap:anywhere]"
      data-design="subject"
    >
      {subject || "(no subject)"}
    </h1>
  );
}
