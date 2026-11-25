import { LegalLinks } from "@/components/auth/legal-links";

export function LandingFooter() {
  return (
    <footer className="flex items-center justify-between py-8 text-label text-muted-foreground">
      <span>© {new Date().getFullYear()} Avazal</span>
      <LegalLinks />
    </footer>
  );
}
