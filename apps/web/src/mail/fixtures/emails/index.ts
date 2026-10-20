import { DESIGNED_EMAILS } from "@/mail/fixtures/emails/designed";
import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";
import { ENCODING_EMAILS } from "@/mail/fixtures/emails/encoding";
import { EXTREME_EMAILS } from "@/mail/fixtures/emails/extremes";
import { HOSTILE_EMAILS } from "@/mail/fixtures/emails/hostile";
import { IMAGE_EMAILS } from "@/mail/fixtures/emails/images";
import { PLAIN_EMAILS } from "@/mail/fixtures/emails/plain";
import { QUOTED_EMAILS } from "@/mail/fixtures/emails/quoted";
import { SIMPLE_EMAILS } from "@/mail/fixtures/emails/simple-html";
import { TRANSACTIONAL_EMAILS } from "@/mail/fixtures/emails/transactional";

export const EMAIL_CORPUS: readonly EmailFixture[] = [
  ...PLAIN_EMAILS,
  ...SIMPLE_EMAILS,
  ...DESIGNED_EMAILS,
  ...TRANSACTIONAL_EMAILS,
  ...QUOTED_EMAILS,
  ...IMAGE_EMAILS,
  ...HOSTILE_EMAILS,
  ...ENCODING_EMAILS,
  ...EXTREME_EMAILS,
];
