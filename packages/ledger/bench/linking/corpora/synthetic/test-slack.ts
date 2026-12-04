export const testSlack = `
root-plain|sorry to be a pain but {plain}. cc whoever owns this
root-plain|seen in prod this morning: {plain}
root-plain|customer success flagged it again - {plain}
root-plain|hmm, {plain}. did something change in the last release?
root-plain|am i going mad or is it true that {plain}
root-plain|three tickets from sales about this now, {plain}
root-plain|{plain}. happy to jump on a call if easier
root-plain|dogfooding today and noticed {plain}
root-plain|late night finding: {plain}
root-vague|morning all, something's up, will explain below
root-vague|could do with a hand from platform when you've a moment
root-vague|raising this here before it becomes an incident
root-vague|not urgent but it's annoying me, thread follows
root-vague|following up on yesterday's chat, still no joy
root-vague|a bit of a mystery this one
root-caption|{plain} - see the clip
root-caption|made a short demo: {plain}
root-caption|loom attached. {plain}
root-caption|recorded my screen to show it, {plain}
caption|demo clip pr{n}
caption|loom of changes in {n}
caption|before and after for pull #{n}
caption|capture covering PR #{n}
root-key|{key} again. {plain}
root-key|picking {key} up this sprint, {plain}
root-key|{key} - {plain}. is anyone already on it?
root-key|{plain}, tracked as {key}
root-key|can we bump priority on {key}? {plain}
root-key|ticket {key} captures it: {plain}
root-url|{plain}. patch: {url}
root-url|please review {url} when you can, {plain}
root-url|{url} is up for this. {plain}
root-url|linking {url} for the record, {plain}
root-url|merge {url} please? {plain}
root-pr|pull #{n} needs a second approver, {plain}
root-pr|where did we get to with #{n}? {plain}
root-pr|PR #{n} fixes it i reckon, {plain}
root-pr|rebased pr {n}, {plain}
root-pr|can we ship #{n} today? {plain}
root-pr|reviewing pr{n} now, {plain}
reply-plain|ditto, {plain}
reply-plain|can add: {plain}
reply-plain|spotted it too - {plain}
reply-plain|from the customer side: {plain}
reply-plain|steps: open it, wait, and then {plain}
reply-plain|support confirms: {plain}
reply-chat|approved
reply-chat|nice one
reply-chat|on it
reply-chat|any logs to share?
reply-chat|i can pair at two if that helps
reply-chat|are we sure it's not the cdn
reply-chat|nope, not seeing it on my end
reply-chat|queueing it behind the incident review
reply-chat|worth a postmortem imo
reply-chat|merged and watching dashboards
reply-chat|good catch, thank you
reply-chat|need more context before i can help
reply-chat|following along :popcorn:
reply-chat|parking this until monday
reply-chat|retried, same outcome
reply-key|ticket for it: {key}
reply-key|cf. {key}
reply-key|i opened {key} earlier
reply-key|{key} is the one to watch
reply-url|pr up at {url}
reply-url|try {url}
reply-url|diff lives in {url}
reply-url|look at {url} for the fix
reply-pr|#{n} should do it
reply-pr|check pr #{n}
reply-pr|pull {n} is the candidate fix
reply-pr|pr{n} is waiting on ci
hedge-pr|this isn't what #{other} is about, fwiw
hedge-pr|nothing to do with PR {other}
hedge-pr|(pr{other} is separate, don't conflate)
hedge-key|similar to {other} perhaps, but not the same bug
hedge-key|no link to {other}, different cause
hedge-key|{other} looked the same at first glance but it isn't
twokey|picking up {key} here; {other} is not part of this, {plain}
twokey|{plain}. that is {key}, whereas {other} was a different issue entirely
twokey|scope is {key} only, {other} is parked separately. {plain}
drift|completely different subject, whose turn is it to host demo day
drift|changing topic: are we still doing the quarterly planning offsite
drift|sorry to hijack, has the build agent pool been resized
drift|btw the printer on two is jammed again
drift|and someone left their umbrella by the kitchen
noise-root|team lunch thursday, vote in the poll please
noise-root|new joiner starts monday, say hi when you see them
noise-root|is the parking garage open over the bank holiday
noise-root|friendly reminder to submit timesheets
noise-root|who's got the spare monitor cable
noise-root|office closed early tomorrow for maintenance
noise-root|birthday cake in the kitchen at four
noise-root|looking for recommendations for a good standing mat
noise-reply|ta
noise-reply|cheers
noise-reply|yes please
noise-reply|see you there
noise-reply|ooh nice
noise-reply|not me sorry
noise-reply|sorted
noise-topic|does anybody remember why we built {entity} that way?
noise-topic|for the wiki: what is the intended behaviour of {entity}
noise-topic|trying to onboard a contractor on {entity}, any diagrams?
noise-topic|curious how competitors approach {entity}
standup-head|weekly note, {name} writing:
standup-head|friday wrap up by {name}
standup-head|what the team is on this week ({name})
standup-head|{name}: in flight right now
`;
