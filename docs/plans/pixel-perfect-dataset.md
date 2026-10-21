# Pixel-perfect dataset

One set of mail at `DESIGN_NOW = Wednesday 21 October 2026, 10:15` (Europe/London). Every in-scope artboard and the dev fixture (`components/dev/design-fixtures.ts`) derive from it (D-14). When Paper and this file disagree, this file wins and Paper is fixed.

## Display rules

These are how the app turns the data into what the artboards show. The code implements them; Paper follows them.

- **List order:** newest `lastMessageAt` first, grouped by day: "Today", "Yesterday", then "Monday 19th October", with the year added for anything over a year old ("Thursday 14th August 2025").
- **List time:** today shows `9:58`, older shows `4:12 PM`.
- **Classification square:** the 7×7 dot in View 2 is the thread's tab colour.
- **Sender column:** the counterpart's name. A waiting thread (you sent last) shows `To <name>` in All. In the Waiting view it shows the name only.
- **Preview:** the latest message's text. When you sent last it starts with `You: `.
- **Row chip in All and label views** (first match wins):
  1. A draft that's `Ready` with gaps: `1 gap` (brand text on brand tint).
  2. A draft that's `Ready` on a waiting thread: `Follow-up ready`.
  3. A draft that's `Ready`: `Draft ready`.
  4. A draft that's `Stale`: `Out of date`.
  5. Waiting: `Waiting <n>d`, where n is whole days since you sent (minimum 1).
  6. The first label that isn't the label view being shown: its name (`Investors`).
  7. Nothing.
- **Waiting view (View 3):** two groups. Overdue means the time since you sent is more than twice `typicalReplyHours`. Chip: `Follow-up ready` if there's a draft, else `Usually <typical>`. Time: elapsed since you sent ("5 days", "3 hours"), amber when overdue.
- **People (sidebar):** senders of Needs reply threads, newest first, at most 8. Count = that sender's unread Needs reply threads, shown only when above 0, bold name when above 0. Time: `9:58` for today, otherwise the short weekday (`Tue`) within 6 days, otherwise `19 Oct`.
- **Nav counts:** Inbox = Needs reply count. Drafts = threads with a `Ready` or `Stale` draft plus compose drafts. Scheduled has no count.
- **Pills:** All = every inbox thread. Needs reply, Waiting, Updates and Other = each tab's count. Then each label with its count.

## Threads in the inbox

`R` = read, `U` = unread. Times are 21 Oct 2026 unless a day is given.

| id | Tab | Sender | Subject | Latest message (preview) | At | Read | Draft | Labels |
|---|---|---|---|---|---|---|---|---|
| `thr_design_maya` | needs_reply | Maya Chen | Partner meeting next week? | Tuesday is out for the partners. Wednesday at 2 or Thursday? Either works on our side. | 9:58 | U | Ready | investors |
| `thr_design_daniel` | needs_reply | Daniel Ortiz | Pilot contract redlines | Legal is fine with everything except 7.2, the retention clause. Could we do 6 months with an option to extend? And what would the retention fee be after that? | 9:12 | U | Ready, 1 gap | |
| `thr_design_linear` | updates | Linear | Weekly digest | 12 issues closed, 4 opened in Avazal this week. | 8:40 | U | | |
| `thr_design_github` | updates | GitHub | [avazal/core] Review requested on #418 | sam-ito requested your review on inbox day groups. | 8:12 | U | | |
| `thr_design_priya` | needs_reply | Priya Raman | Intro: Avazal and Lumen Health | Charlie, meet Jordan. Their COO is replacing their CRM. | 7:58 | R | | |
| `thr_design_rachel` | waiting | Rachel Green, Sam Ito | Harbor rollout timeline | You: Can we confirm depots 3 and 4 for the week of the 9th? | 7:15 | R | | |
| `thr_design_calendly` | updates | Calendly | New event: Jordan Lee | Thursday 22nd October, 3:00 PM – 3:30 PM. | 7:12 | R | | |
| `thr_design_stripe` | updates | Stripe | Your October invoice | Invoice #4021 for $240.00 is now available. | Tue 20th 6:02 PM | R | | |
| `thr_design_sarah` | needs_reply | Sarah Kim | Harbor PM call notes | They need 8 years of tenant history before March. | Tue 20th 4:12 PM | R | Stale | |
| `thr_design_tom` | needs_reply | Tom Becker | Lunch on Thursday? | Dishoom at 12:30 works for me if it does for you. | Tue 20th 11:05 AM | R | | |
| `thr_design_vercel` | updates | Vercel | Deployment ready | avazal-web is live on production. | Tue 20th 9:41 AM | R | | |
| `thr_design_jordan` | waiting | Jordan Lee | Lumen Health demo | You: Thursday at 3 or Friday at 10 both work for a demo. | Tue 20th 9:30 AM | R | | |
| `thr_design_harbor` | updates | Harbor Property Group | October tenant newsletter | Lift maintenance on the 28th, plus the new recycling schedule. | Tue 20th 8:00 AM | R | | |
| `thr_design_ana` | needs_reply | Ana Ruiz | Board deck feedback | Left comments on slides 4 and 9. The pipeline slide could lead with the pilot conversion. | Mon 19th 5:40 PM | R | | investors |
| `thr_design_notion` | updates | Notion | Your workspace summary | 3 pages edited, 2 comments waiting on you. | Mon 19th 9:00 AM | R | | |
| `thr_design_google` | updates | Google Workspace | Security alert | New sign-in on Mac from London, United Kingdom. | Mon 19th 7:31 AM | R | | |
| `thr_design_ben` | needs_reply | Ben Ashworth | Cohort numbers | +1, the retention slide is the one to lead with. | Sat 17th 10:20 AM | R | | investors |
| `thr_design_owen` | waiting | Owen Price | Pro-rata allocation | You: Hi Owen, attached is the pro-rata allocation for the extension. | Sat 17th 10:05 AM | R | Ready | investors |
| `thr_design_nina` | waiting | Nina Okafor, Ola Martins | Renewal pricing for 2027 | You: Hi Nina and Ola, attached is the 2027 pricing split across all 40 buildings. | Fri 16th 2:30 PM | R | Ready | |
| `thr_design_attio` | other | Lena at Attio | Quick question about your CRM stack | Saw Avazal is growing fast. Worth a 15-minute call? | Fri 16th 9:10 AM | R | | |
| `thr_design_seed` | other | Daniel Ortiz +2 | Seed round intro | Looping in Maya and Ana from Northwind, who lead our seed investments. | Tue 13th 4:05 PM | R | | investors |
| `thr_design_dataroom` | other | Rachel Green | Data room access | Thanks for the invite, I can see everything now. | Tue 13th 11:30 AM | R | | investors |
| `thr_design_owen_wire` | updates | Owen Price | Pre-seed wire confirmation | Funds sent this morning, should land by Monday. | Fri 12 Dec 2025 9:15 AM | R | | investors |
| `thr_design_founders` | needs_reply | Tom Becker | Intro from the Founders dinner | Great meeting you last night — keen to stay in touch. | Thu 14 Aug 2025 3:30 PM | R | | |

### Derived counts

- **Tabs:** Needs reply 8 (maya, daniel, priya, sarah, tom, ana, ben, founders), Waiting 4 (rachel, jordan, owen, nina), Updates 9, Other 3. All 24.
- **Labels:** Investors 7 (maya, ana, ben, owen, seed, dataroom, owen_wire).
- **Nav:** Inbox 8, Drafts 7 (maya, daniel, sarah, owen, nina, plus 2 compose drafts).
- **People:** Maya Chen `1` 9:58, Daniel Ortiz `1` 9:12, Priya Raman 7:58, Sarah Kim Tue, Tom Becker Tue, Ana Ruiz Mon, Ben Ashworth Sat. Tom's 2025 thread folds into his row.
- **Waiting view:** Overdue: Nina (5 days, Follow-up ready, typical 24h), Owen (4 days, Follow-up ready, typical 24h). Waiting: Jordan (1 day, Usually 2 days, typical 48h), Rachel and Sam (3 hours, no chip, typical null).
- **Updates view:** Linear and GitHub unread.
- **Investors view:** 7 threads, no Investors chips (rule 6).

## Compose drafts

| id | To | Subject | Body start | At |
|---|---|---|---|---|
| `cmp_design_jordan` | Jordan Lee | (none) | Hi Jordan, great to meet you through Priya. Before the demo | 8:05 |
| `cmp_design_hiring` | (none) | Hiring plan for Q1 | Two engineers and a designer, starting January. | Tue 20th 10:40 AM |

## Scheduled sends

| id | To | Subject | Body start | Send at |
|---|---|---|---|---|
| `out_design_daniel` | Daniel Ortiz | Pilot contract redlines | Signed copy attached. Looking forward to kicking off. | 21 Oct 8:00 PM |
| `out_design_nina` | Nina Okafor | Renewal pricing for 2027 | Following up on the pricing. Happy to jump on a call. | Thu 22nd 9:00 AM |
| `thr_design_investors` | Maya Chen, Ben Ashworth, Ana Ruiz | October investor update | Highlights: Harbor pilot signed, 3 new logos, burn down 12%. | Mon 26th 8:30 AM |
| `out_design_tom` | Tom Becker | Happy new year | Lunch to kick off the year? Same place as last time. | Fri 8 Jan 2027 10:00 AM |

## Possibly not spam

| Sender | Subject | Preview | At |
|---|---|---|---|
| Priya Raman | Signed NDA attached | Here's the countersigned copy for the Lumen intro. | Tue 20th 5:20 PM |
| Sarah Kim | Tenant export (CSV, 14 MB) | Download link expires in 7 days. | Tue 20th 3:02 PM |

## Thread tabs

"Board deck feedback" (Ana Ruiz, `thr_design_ana`) and "Seed round intro" (Daniel Ortiz, `thr_design_seed`). Avatars use the sender's colour.

## Reader content

Message text comes from the reader artboards, after P-9:

- `thr_design_maya`: Reader 5 and Reply A.
- `thr_design_daniel`: Readers 3 and 6.
- `thr_design_stripe`: Reader 1. The HTML body is the invoice card.
- `thr_design_owen`: Reader 2, rewritten from Nina's short thread. Four messages: Owen Mon 12th, you Tue 13th, Owen Wed 14th, then you Sat 17th 10:05 AM with `pro-rata-allocation.pdf` (184 KB), plus the follow-up draft.
- `thr_design_nina`: Reader 9 (12 messages, middle folded). Readers 10 and 11 show its loading and error states.
- `thr_design_investors`: Reader 4.

## Changes this forces in Paper (P-9)

- Every sidebar: the counts and People above.
- View 2 and Selected 1: the All list above, with pills All 24, Needs reply 8, Waiting 4, Updates 9, Other 3, Investors 7.
- Toast 1: View 2 without Maya. Inbox 7, Needs reply 7, All 23, and Maya leaves People.
- View 3: Owen replaces Ben, previews follow the latest messages, and the pills row is added.
- View 4: the pills row is added (Updates active), plus the Owen wire row under its own day. Stripe's chip is removed. The tab is Inbox, and there's no header count (D-16).
- View 5: the pills row is added (Investors active), plus Owen's wire and Owen's pro-rata rows. 7 threads, no Investors chips.
- View 7: Owen and Nina follow-ups replace the Failed row. 7 drafts.
- View 8: "4 scheduled", "In 10 hours", and the "Unless she replies" chip is removed (no backend, D-17).
- View 10: the pills row with Needs reply active. "You handled 12 threads today" is removed (no data, D-17). Updates 9, Waiting 4.
- Reader 2: becomes Owen's thread, "2 of 4".
- Reader 9: back row reads "1 of 4". The thread is Nina's canonical thread.
- Readers 1 and 5: "n of 24" from the All list position (Maya 1, Stripe 8).
- Reader 3 and Reader 6: "2 of 7" in Drafts.
