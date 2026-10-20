import type { EmailFixture } from "@/mail/fixtures/emails/email-fixture";

const lines = (...rows: string[]) => rows.join("\r\n");

const JAPANESE_LONG_LINE =
  "来週の火曜日に新しいプロジェクトの打ち合わせを行います。場所は東京本社の第三会議室です。資料は前日までに共有フォルダへ保存しておきますので、事前にご確認いただけますと幸いです。ご不明な点がございましたらいつでもご連絡ください。".repeat(
    3
  );

export const ENCODING_EMAILS: readonly EmailFixture[] = [
  {
    slug: "encoding-french-latin1-entities",
    subject: "Réunion à Genève",
    from: "Élodie Marchand <elodie.marchand@mail.example>",
    category: "encoding",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"></head><body><p>Bonjour Fran&ccedil;ois,</p><p>La R&eacute;union &agrave; Gen&egrave;ve est confirm&eacute;e pour mardi. Le co&ucirc;t est de 120&nbsp;&euro; par personne.</p><p>Voici le programme : arrivée à 9h, café, puis présentation du projet. À bientôt !</p><p>Cordialement,<br>Élodie</p></body></html>`,
    text: lines(
      "Bonjour François,",
      "",
      "La Réunion à Genève est confirmée pour mardi. Le coût est de 120 € par personne.",
      "",
      "Voici le programme : arrivée à 9h, café, puis présentation du projet. À bientôt !",
      "",
      "Cordialement,",
      "Élodie"
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "Bonjour François,",
        "La Réunion à Genève est confirmée pour mardi.",
        "€ par personne",
        "arrivée à 9h, café",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-windows-1252-smart-punctuation",
    subject: "Q3 update — draft",
    from: "Brian Hollis <brian.hollis@outlook.example>",
    category: "encoding",
    html: `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1252"><style>p.MsoNormal{margin:0cm;font-size:11.0pt;font-family:"Calibri",sans-serif}</style></head><body lang="EN-US"><div class="WordSection1"><p class="MsoNormal">Hi team,</p><p class="MsoNormal">&nbsp;</p><p class="MsoNormal">Here&#8217;s the draft &#8211; please don&rsquo;t share it yet. “Smart quotes” and ‘single quotes’ should survive.</p><p class="MsoNormal">Pages 4–9 cover revenue — the numbers are rough… but close.</p><p class="MsoNormal">Entities: &ldquo;left&rdquo; &lsquo;right&rsquo; &mdash; &ndash; &hellip;</p></div></body></html>`,
    text: lines(
      "Hi team,",
      "",
      "Here’s the draft – please don’t share it yet. “Smart quotes” and ‘single quotes’ should survive.",
      "",
      "Pages 4–9 cover revenue — the numbers are rough… but close."
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "Here’s the draft – please don’t share it yet.",
        "“Smart quotes” and ‘single quotes’ should survive.",
        "Pages 4–9 cover revenue — the numbers are rough… but close.",
        "“left” ‘right’ — – …",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-german-umlauts-and-eszett",
    subject: "Straßenfest am Samstag",
    from: "Jürgen Köhler <juergen.koehler@mail.example>",
    category: "encoding",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"></head><body><p>Liebe Nachbarn,</p><p>das Stra&szlig;enfest findet am Samstag statt. Wir freuen uns auf Gr&uuml;&szlig;e, Gl&uuml;hwein und &Auml;pfel vom Gro&szlig;markt.</p><p>Bitte bringt Kuchen mit. Süßes, Käse und Öl sind willkommen. Größe spielt keine Rolle.</p><p>Viele Grüße<br>Jürgen</p></body></html>`,
    text: lines(
      "Liebe Nachbarn,",
      "",
      "das Straßenfest findet am Samstag statt. Wir freuen uns auf Grüße, Glühwein und Äpfel vom Großmarkt.",
      "",
      "Bitte bringt Kuchen mit. Süßes, Käse und Öl sind willkommen. Größe spielt keine Rolle.",
      "",
      "Viele Grüße",
      "Jürgen"
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "das Straßenfest findet am Samstag statt.",
        "Grüße, Glühwein und Äpfel vom Großmarkt.",
        "Süßes, Käse und Öl sind willkommen.",
        "Viele Grüße",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-japanese-no-spaces",
    subject: "来週の打ち合わせについて",
    from: "田中 太郎 <taro.tanaka@mail.example>",
    category: "encoding",
    html: `<html><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"></head><body><div>田中です。お世話になっております。</div><div><br></div><div>${JAPANESE_LONG_LINE}</div><div><br></div><div>よろしくお願いいたします。</div></body></html>`,
    text: lines(
      "田中です。お世話になっております。",
      "",
      JAPANESE_LONG_LINE,
      "",
      "よろしくお願いいたします。"
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "田中です。お世話になっております。",
        "来週の火曜日に新しいプロジェクトの打ち合わせを行います。",
        "よろしくお願いいたします。",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-chinese-simplified",
    subject: "会议纪要和下一步安排",
    from: "李明 <li.ming@mail.example>",
    category: "encoding",
    html: `<html><head><meta charset="utf-8"></head><body><p>各位同事好：</p><p>今天的项目会议已经结束，会议纪要见下方。请大家在周五之前确认各自负责的任务，并及时反馈遇到的问题。</p><p>下一次会议定于下周三上午十点，地点在三楼会议室。</p><p>谢谢！<br>李明</p></body></html>`,
    text: lines(
      "各位同事好：",
      "",
      "今天的项目会议已经结束，会议纪要见下方。请大家在周五之前确认各自负责的任务，并及时反馈遇到的问题。",
      "",
      "下一次会议定于下周三上午十点，地点在三楼会议室。",
      "",
      "谢谢！",
      "李明"
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "各位同事好：",
        "今天的项目会议已经结束，会议纪要见下方。",
        "下一次会议定于下周三上午十点，地点在三楼会议室。",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-arabic-rtl-explicit-dir",
    subject: "اجتماع يوم الأحد",
    from: "ليلى حداد <layla.haddad@mail.example>",
    category: "encoding",
    html: `<html dir="rtl"><head><meta charset="utf-8"></head><body dir="rtl"><div dir="rtl">مرحبا أحمد،</div><div dir="rtl"><br></div><div dir="rtl">سيعقد الاجتماع يوم الأحد في تمام الساعة العاشرة صباحا. يرجى إحضار التقرير الشهري.</div><div dir="rtl"><br></div><div dir="rtl">مع تحياتي،<br>ليلى</div></body></html>`,
    text: lines(
      "مرحبا أحمد،",
      "",
      "سيعقد الاجتماع يوم الأحد في تمام الساعة العاشرة صباحا. يرجى إحضار التقرير الشهري.",
      "",
      "مع تحياتي،",
      "ليلى"
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "مرحبا أحمد،",
        "سيعقد الاجتماع يوم الأحد في تمام الساعة العاشرة صباحا.",
        "يرجى إحضار التقرير الشهري.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-arabic-rtl-no-dir-attribute",
    subject: "تأكيد الحجز",
    from: "فندق النخيل <reservations@nakheel-hotel.example>",
    category: "encoding",
    html: `<html><head><meta charset="utf-8"></head><body><p>عزيزي العميل،</p><p>تم تأكيد حجزك في الفندق من الثلاثاء إلى الجمعة. رقم الحجز: 48213.</p><p>نتطلع إلى استقبالك.</p></body></html>`,
    text: lines(
      "عزيزي العميل،",
      "",
      "تم تأكيد حجزك في الفندق من الثلاثاء إلى الجمعة. رقم الحجز: 48213.",
      "",
      "نتطلع إلى استقبالك."
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "عزيزي العميل،",
        "تم تأكيد حجزك في الفندق من الثلاثاء إلى الجمعة.",
        "نتطلع إلى استقبالك.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
  {
    slug: "encoding-nbsp-zwnj-shy",
    subject: "Spacing and hyphenation test",
    from: "Typo Lab <lab@typolab.example>",
    category: "encoding",
    html: `<html><head><meta charset="utf-8"></head><body><p>Spaced&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;out&nbsp;words stay together.</p><p>Persian half&zwnj;space: می&zwnj;خواهم</p><p>Donau&shy;dampf&shy;schiff&shy;fahrts&shy;gesellschafts&shy;kapitän is a long German compound word that may hyphenate.</p><p>Zero&#8203;width&#8203;break and a non&#8209;breaking hyphen.</p></body></html>`,
    text: lines(
      "Spaced      out words stay together.",
      "",
      "Persian half‌space: می‌خواهم",
      "",
      "Donaudampfschifffahrtsgesellschaftskapitän is a long German compound word that may hyphenate."
    ),
    expected: {
      surface: { light: "app", dark: "app" },
      present: [
        "words stay together.",
        "is a long German compound word that may hyphenate.",
        "and a non‑breaking hyphen.",
      ],
      folded: [],
      quoted: false,
      absent: [],
    },
  },
];
