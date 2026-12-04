# Calendar grid spec

Source: Paper file "Charlie 2", page "Calendar scale", boards K1–K5 and L0–L5 in dark and light. Status: built. 96px and style 2, Soft colour, picked by Charlie, 4 November 2026. Selected uses foreground (`ink`), not primary. Index rows 123 and 124. Before this there were no calendar boards in Charlie 2 and no calendar spec.

## Before this

`HOUR_HEIGHT` was 72 and `MIN_BLOCK_MINUTES` 30. A 15 minute event starts at the right time but draws 30 minutes tall, so it overruns its end and takes lanes from events it doesn't overlap. Titles use `line-clamp-1 break-words`, which wraps at a word and clamps, so "Tegus Consulting - Intro Call!" shows as "Tegus...".

## Options (K1)

| Option | 15 min | 5 min | Hours in a 760px window | Full day |
|---|---|---|---|---|
| A · 72px | 18px, 11px text | 6px | 10.5 | 1,728px |
| B · 96px (picked) | 24px, 12px text | 8px | 7.9 | 2,304px |
| C · 120px | 30px, 12px text | 10px | 6.3 | 2,880px |

Picked: 96px gives a quarter hour one clean 12px line and still fits a working day. Every option drops the 30 minute floor.

## Event block (K2, values at 96px)

| Element | Value |
|---|---|
| Height | True duration minus 1px, from the true start. The 1px keeps back-to-back events apart. |
| Lanes | Computed from true end times. |
| 38px and up | `px-1.5 py-1`. Title 12 / 16 medium, wraps to the lines that fit. Time 11 / 14 `ink-muted` below. |
| 14–37px | One line, centred. Title truncates by character. Time 11 / 14 `ink-muted` at the right in week view, straight after the title in day view, dropped below 110px wide. Under 20px the title is 11 / 14. |
| Under 14px | Bar only, 3px radius. Title and time 11 / 14 below it when the next 14px is free, else tooltip only. |
| Under 100px wide | Title stays on one line at any height. Never breaks inside a word. |
| Rest | `raised`, 1px `border`, `rounded-sm`, no shadow. |
| Hover | 1px `line-strong`. |
| Selected | Style fill plus 10 points, 1.5px `ink` ring. |
| Tentative | `raised`, 1px dashed `line-strong`. From `status`. |
| Free | `panel`, 1px dashed `hairline`, `ink-muted`. Unchanged. |
| Declined · Parked | No fill, 1px `border-subtle`, `ink-faint`. No strikethrough. |

## Event style (L0–L5)

Charlie asked for events that stand off the background, with colour and opacity like Google Calendar. All five keep the K2 layout. Style 2 is picked, so its fills replace the neutral Rest, Hover, Tentative and Free rows above.

| Style | Fill | Text | Past | Current |
|---|---|---|---|---|
| 1 · Lifted neutral | White 10% (dark), slate 7% (light), no border | `ink` | Same | Same |
| 2 · Soft colour (picked) | Calendar colour at 40% (dark), 24% (light), no border | `ink` | 16% / 11%, `ink-secondary` | 58% / 38% |
| 3 · Solid colour | Calendar colour at 100% | White | 32% / 24%, `ink` | Same as upcoming |
| 4 · Colour dot | As 1, plus a 6px calendar dot | `ink` | Same | Same |
| 5 · Now in ink | As 1 | `ink` | Outline, `ink-faint` | `ink` fill, `panel` text |

In style 2: hover adds 8 points of colour, selected adds 10 and a 1.5px `ink` ring, tentative is 12% / 8% with a dashed 75% colour line, free is 12% / 8% with `ink-muted`, declined stays an outline. No accent bars, and text never takes the calendar colour. The now line gets a 1px `panel` halo so it reads over a blue event.

Why 2 over 3: white text fails on light calendar colours such as gold, and Google's palette is the person's choice, so style 3 needs a text colour rule per calendar. Style 2 keeps `ink` text on every colour.

## Grid (K3–K5)

The [Calendar header](../../apps/web/src/calendar/layout/calendar-header.tsx) uses `HeaderBar size="lg"` with Today, previous/next, the range title and a segmented Day/Week/Month switch. Keep the switch's space reserved while the calendar list loads. Switch views without changing the chosen date. The URL uses `view=day|week|month` and `date=YYYY-MM-DD`; [old `week` links still resolve](../../apps/web/src/calendar/layout/calendar-search.test.ts). Day uses a single column of the week grid. The [month grid](../../apps/web/src/calendar/grid/month-view.tsx) has six rows of seven days, up to three events per day and a remaining count; opening a cell goes to that day.

| Element | Value |
|---|---|
| Hour line | 1px `border-subtle`. |
| Half-hour line | Removed (Premium polish): hour lines only. |
| Hour label | 10 / 12 `ink-faint`, unchanged. |
| Now line | 1px `brand`, 7px dot, above events, today's column only. Unchanged, and it moves with the scale. |
| Opening scroll | 08:00 in both views, replacing 07:00 in week and 08:00 in day. If an event in view starts earlier, 30 minutes above it. If `workingHours` is set, its start replaces 08:00. Viewing today with now outside the window: now at a third of the viewport. |
| Pane open | Columns narrow to about 107px. Same rules, time drops on one-line events. |

## Data

| Board | Route | Used for |
|---|---|---|
| K1–K5, L0–L5 | `GET /v1/calendar/events` | `time`, `title`, `availability`, `status`, `calendarId` |
| L0–L5 | `GET /v1/calendar/calendars` | `color` per calendar |
| K5 | `GET /v1/calendar/events/:eventId` | The pane, including your response |
| Opening scroll | Scheduling settings `workingHours` | First working hour |

## Gaps

- Calendar colour: `color` is a free hex from Google and can be null. Null falls back to style 1. `event-fill` in `theme.css` mixes it at render, so no tokens per calendar. The boards use the avatar tones and invented Product, Hiring and Personal calendars as stand-ins.
- The thread day pane has no clock, so its events never fade or deepen.
- Events shorter than 5 minutes draw at 5, so a zero-length event stays visible.
- Opening scroll runs once on mount, so events that arrive later don't move the view.
- Declined: `CalendarEventView` has no response for the signed-in person. It's only in the event detail, so the board marks it Parked. Needs a `response` field on the list.
- Tentative means the event's own `status`. Your own "maybe" isn't in the list either; same fix.
- Month view is unaffected.
