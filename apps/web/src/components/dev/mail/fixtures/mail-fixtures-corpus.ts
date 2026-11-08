import type { ThreadDetail, ThreadMessage } from "@avazal/schema/mail/ai";
import {
  at,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { EMAIL_CORPUS } from "@/mail/fixtures/emails";
import type {
  EmailCategory,
  EmailFixture,
} from "@/mail/fixtures/emails/email-fixture";

const UPDATES: ReadonlySet<EmailCategory> = new Set([
  "designed",
  "transactional",
  "images",
  "hostile",
]);

const corpusThreadId = (slug: string) => `mthr_corpus_${slug}`;

const corpusMessage = (
  fixture: EmailFixture,
  index: number,
  from = fixture.from
): ThreadMessage => ({
  ...message(`mmsg_corpus_${fixture.slug}_${index}`, {
    from,
    to: OWNER,
    sentAt: at(18, 9, index),
    text: fixture.text,
  }),
  html: fixture.html,
});

const bySlug = (slug: string) => {
  const fixture = EMAIL_CORPUS.find((candidate) => candidate.slug === slug);
  if (fixture === undefined) {
    throw new Error(`missing corpus fixture ${slug}`);
  }
  return fixture;
};

const THREAD_SLUGS = [
  "simple-gmail-composed",
  "designed-mailchimp-newsletter",
  "plain-gmail-reply-quote",
  "quoted-outlook-desktop-reply",
  "quoted-gmail-reply",
];

const mixedThread = thread(corpusThreadId("mixed-thread"), {
  from: bySlug("quoted-gmail-reply").from,
  subject: "Corpus: a thread mixing every body kind",
  tab: "other",
  messages: THREAD_SLUGS.map((slug, index) =>
    corpusMessage(bySlug(slug), index)
  ),
});

export const CORPUS: readonly ThreadDetail[] = [
  ...EMAIL_CORPUS.map((fixture, index) =>
    thread(corpusThreadId(fixture.slug), {
      from: fixture.from,
      subject: fixture.subject,
      tab: UPDATES.has(fixture.category) ? "updates" : "other",
      messages: [corpusMessage(fixture, index)],
    })
  ),
  mixedThread,
];
