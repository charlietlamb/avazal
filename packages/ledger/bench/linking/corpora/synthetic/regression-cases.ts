import type { ScenarioSplit } from "./scenarios-draft";

interface RegressionCase {
  readonly alternative: string;
  readonly area: string;
  readonly change: string;
  readonly companion: string;
  readonly followUp: string;
  readonly negative: string;
  readonly slack: readonly [string, string];
  readonly ticket: string;
  readonly unrelatedTicket: string;
}

export const regressionCases = {
  dev: [
    {
      area: "checkout",
      ticket: "Preserve cart after a declined payment",
      change: "Retain basket on card authorization failure",
      followUp: "Handle retry after the retained basket is restored",
      companion: "Instrument checkout authorization failures",
      alternative: "Retain basket on delivery quote failure",
      unrelatedTicket: "Preserve delivery selection when quotes expire",
      slack: [
        "When my card bounced, everything I was about to buy disappeared.",
        "The fix should let me try another way to pay without shopping again.",
      ],
      negative: "Anyone free to watch the checkout rollout from the war room?",
    },
    {
      area: "calendar",
      ticket: "Stop duplicate reminders for rescheduled appointments",
      change: "Invalidate reminder jobs after an appointment moves",
      followUp: "Exercise repeated reschedules in the reminder worker",
      companion: "Expose reminder delivery metrics for moved appointments",
      alternative: "Invalidate reminder jobs after calendar removal",
      unrelatedTicket: "Clean up reminders on deleted calendars",
      slack: [
        "Moving the appointment leaves a reminder at the old time.",
        "We should only buzz once, for the new slot.",
      ],
      negative:
        "The calendar team lunch moved; don't set a reminder for the old slot.",
    },
    {
      area: "warehouse",
      ticket: "Keep scan order when the handheld reconnects",
      change: "Replay queued warehouse scans in arrival order",
      followUp: "Prevent reconnect replay from reversing the handheld buffer",
      companion: "Show replay progress for queued warehouse scans",
      alternative: "Replay queued warehouse scans after shift handoff",
      unrelatedTicket: "Recover scan sessions across operator handoff",
      slack: [
        "Down in the loading bay the reader loses signal for a bit.",
        "When it comes back the boxes turn up in the ledger backwards.",
      ],
      negative: "Could the warehouse crew move the handheld charging station?",
    },
    {
      area: "captions",
      ticket: "Prevent subtitle drift after seeking backwards",
      change: "Reset caption clock on reverse seek",
      followUp: "Rebase subtitle cues when the demuxer seeks backwards",
      companion: "Log caption clock divergence on reverse seek",
      alternative: "Reset caption clock after changing playback speed",
      unrelatedTicket: "Adapt subtitles to playback rate changes",
      slack: [
        "Scrubbing back makes the captions show lines from the wrong scene.",
        "Jumping backwards needs to reset the caption clock.",
      ],
      negative: "Do the captions for the launch reel need a second proofread?",
    },
  ],
  test: [
    {
      area: "greenhouse",
      ticket: "Keep irrigation paused after controller reboot",
      change: "Persist greenhouse irrigation overrides across power cycles",
      followUp: "Hold watering outputs until the override has been restored",
      companion:
        "Indicate persisted irrigation overrides on the controller display",
      alternative:
        "Persist greenhouse irrigation schedules across power cycles",
      unrelatedTicket: "Restore watering timetable after power loss",
      slack: [
        "The beds got soaked when the breaker tripped overnight.",
        "Manual hold was on yesterday. Don't start watering just because the panel came back.",
      ],
      negative:
        "Can someone bring spare gloves to the greenhouse before watering?",
    },
    {
      area: "roster",
      ticket: "Do not publish unapproved shift swaps",
      change: "Filter tentative swap assignments from roster exports",
      followUp: "Honor accepted-only booking on re-exported rosters",
      companion: "Mark tentative swap assignments in the roster preview",
      alternative: "Filter vacant shifts from roster exports",
      unrelatedTicket: "Hide unstaffed slots in downloaded schedules",
      slack: [
        "Payroll thinks I'm already covering Saturday. My swap hasn't been signed off.",
        "They got it from the download, not the planning board.",
      ],
      negative: "Saturday roster volunteers, there's a spare seat in my car.",
    },
    {
      area: "telescope",
      ticket: "Preserve guide offsets when switching optical filters",
      change: "Retain telescope guider calibration across filter wheel changes",
      followUp: "Recheck guider offset after a warm filter wheel restart",
      companion: "Record guider calibration in filter change diagnostics",
      alternative:
        "Retain telescope guider calibration across camera binning changes",
      unrelatedTicket:
        "Reuse pointing calibration when camera resolution changes",
      slack: [
        "Swap in the red glass and our guide star starts wandering.",
        "Don't make the observer line everything up again for a different filter.",
      ],
      negative:
        "Please leave the filter wheel next to the telescope for the school visit.",
    },
    {
      area: "archive",
      ticket: "Restore original folder permissions from snapshots",
      change: "Reapply directory ACLs during archive restore",
      followUp:
        "Apply inherited directory ACLs before restoring snapshot files",
      companion: "Include restored directory ACLs in archive diagnostics",
      alternative: "Reapply directory ACLs during archive export",
      unrelatedTicket: "Record directory permissions in archive downloads",
      slack: [
        "I can open the restored photos, but now I can see my manager's folder too.",
        "The old permissions should come back with the directories from backup.",
      ],
      negative:
        "Is the archive room wide enough for the incoming filing cabinets?",
    },
  ],
  holdout: [
    {
      area: "coupons",
      ticket: "Stop stacking a promo code on top of a loyalty discount",
      change: "Reject coupon codes when a loyalty discount is already applied",
      followUp: "Cover loyalty and coupon ordering in the discount resolver",
      companion: "Log rejected coupon codes with the discount reason",
      alternative: "Reject coupon codes after the order has been submitted",
      unrelatedTicket: "Block coupon redemption on submitted orders",
      slack: [
        "I stacked my loyalty reward and a promo code and got almost everything free.",
        "Only one of those discounts should be allowed to apply.",
      ],
      negative:
        "Is someone covering the coupons booth at the staff fair on Saturday?",
    },
    {
      area: "voicemail",
      ticket: "Keep voicemail greetings after switching phone numbers",
      change: "Carry the custom voicemail greeting over when a line is ported",
      followUp: "Retry greeting transfer when the port job times out",
      companion: "Report greeting transfer outcomes after number porting",
      alternative:
        "Carry the custom voicemail greeting over when a line is reassigned",
      unrelatedTicket: "Reset voicemail greetings for reassigned lines",
      slack: [
        "I moved my number to the new carrier and callers heard the robot voice again.",
        "My recorded greeting should still be there after the move.",
      ],
      negative:
        "The voicemail box in the front office needs a new battery, anyone have one?",
    },
    {
      area: "exports",
      ticket:
        "Keep column order in spreadsheet exports after reordering a report",
      change: "Persist report column order in the exported spreadsheet",
      followUp: "Honor saved column order in scheduled exports",
      companion: "Surface column order in the export preview",
      alternative: "Persist report column widths in the exported spreadsheet",
      unrelatedTicket: "Keep column widths when a report is downloaded",
      slack: [
        "I dragged the columns into the order finance likes, and the downloaded file puts them back the old way.",
        "The file should look like the screen.",
      ],
      negative:
        "Quarterly exports to the auditors are due Friday, who is collecting the sign-offs?",
    },
    {
      area: "avatars",
      ticket: "Stop profile photos from rotating sideways after upload",
      change: "Apply camera orientation before cropping uploaded avatars",
      followUp: "Respect orientation for avatars cropped by the mobile client",
      companion: "Count avatar uploads that arrive with orientation metadata",
      alternative:
        "Apply camera orientation before generating avatar thumbnails",
      unrelatedTicket: "Make avatar thumbnails upright in the member directory",
      slack: [
        "I took my picture on my phone and it shows lying on its side in my profile.",
        "It should be upright, the way it looked in the camera.",
      ],
      negative: "Which avatars should we use for the mascot contest poll?",
    },
  ],
} as const satisfies Record<ScenarioSplit, readonly RegressionCase[]>;
