import { DOCS_URL } from "@avazal/schema/public/docs";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LandingCopy } from "@/components/landing/landing-copy";
import { LandingFrame } from "@/components/landing/landing-frame";
import { PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import { FADE_LINK } from "@/lib/links/link-classes";

const description =
  "Get in touch about Avazal access, support, privacy or security.";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Avazal" },
      { name: "description", content: description },
    ],
    links: [
      { rel: "canonical", href: `${SITE_ORIGIN}/contact` },
      { rel: "alternate", type: "text/markdown", href: "/contact.md" },
    ],
  }),
  component: Contact,
});

function Contact() {
  return (
    <LandingFrame body={description} title="Contact Avazal">
      <LandingCopy>
        <p>
          Email{" "}
          <a className={FADE_LINK} href={`mailto:${PRIVACY_EMAIL}`}>
            {PRIVACY_EMAIL}
          </a>{" "}
          for help getting access or using a workspace. If you’re reporting a
          problem, tell us what you were trying to do, what you expected and
          what happened instead. Include whether you were using the web or Mac
          app. Please don’t send passwords, API keys or workspace contents.
        </p>
        <p>
          For a suspected vulnerability, follow the{" "}
          <a
            className={FADE_LINK}
            href={`${DOCS_URL}/security#reporting-a-problem`}
          >
            security reporting instructions
          </a>
          . To ask about your personal data or request its deletion, see the{" "}
          <Link className={FADE_LINK} to="/privacy">
            Privacy Policy
          </Link>
          .
        </p>
      </LandingCopy>
    </LandingFrame>
  );
}
