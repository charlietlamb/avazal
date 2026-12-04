const LINKS = [
  { label: "Privacy", href: "https://avazal.com/privacy" },
  { label: "Terms", href: "https://avazal.com/terms" },
] as const;

export function LegalLinks() {
  return (
    <nav className="flex items-center gap-5">
      {LINKS.map((link) => (
        <a
          className="text-ink-muted text-label/4.5 outline-none hover:text-ink focus-visible:text-ink"
          href={link.href}
          key={link.label}
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
