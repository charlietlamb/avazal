import type { EmailSurface } from "@/mail/email/email-surface";

export type EmailCategory =
  | "plain"
  | "simple"
  | "designed"
  | "transactional"
  | "quoted"
  | "images"
  | "hostile"
  | "encoding"
  | "extreme";

interface PlainExpectation {
  readonly body: string;
  readonly links: readonly string[];
  readonly quoted: boolean;
  readonly signature: string | null;
}

interface HtmlExpectation {
  readonly absent: readonly string[];
  readonly folded: readonly string[];
  readonly present: readonly string[];
  readonly quoted: boolean;
  readonly surface: {
    readonly dark: EmailSurface;
    readonly light: EmailSurface;
  };
}

interface FixtureBase {
  readonly category: EmailCategory;
  readonly from: string;
  readonly slug: string;
  readonly subject: string;
  readonly text: string;
}

export type EmailFixture =
  | (FixtureBase & {
      readonly html: null;
      readonly expected: PlainExpectation;
    })
  | (FixtureBase & {
      readonly html: string;
      readonly expected: HtmlExpectation;
    });
