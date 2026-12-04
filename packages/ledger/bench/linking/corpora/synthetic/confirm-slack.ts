export const confirmSlack = `
root-plain|bit of a headache from yesterday's rollout: {plain}
root-plain|just got off a call and the client says {plain}
root-plain|reproduced on my laptop twice, {plain}
root-plain|account managers keep forwarding me this one - {plain}
root-plain|wondering whether anyone has noticed that {plain}
root-plain|flagging for whoever triages: {plain}
root-plain|my feed is full of complaints, basically {plain}
root-plain|first thing i saw after coffee, {plain}
root-plain|qa found this overnight. {plain}
root-vague|hello team, got something odd brewing, details in the replies
root-vague|could use fresh eyes from backend whenever you surface
root-vague|writing this down early so it doesn't snowball, see below
root-vague|low priority but it keeps nagging at me, more in thread
root-vague|picking up where we left off on monday, no progress yet
root-vague|weird one, can't quite describe it yet
root-caption|{plain} (recording below)
root-caption|screen capture of the problem: {plain}
root-caption|short video walkthrough, {plain}
root-caption|filmed it so you can see for yourselves. {plain}
caption|screencast for pr{n}
caption|walkthrough, patch number {n}
caption|how it behaves with pull #{n}
caption|recording to go with PR {n}
root-key|{key} is back. {plain}
root-key|taking {key} this week, {plain}
root-key|{key}: {plain}. who else is involved?
root-key|{plain}, filed under {key}
root-key|could {key} get more attention? {plain}
root-key|the write-up is in {key}: {plain}
root-url|{plain}. proposed change: {url}
root-url|could someone look over {url}, {plain}
root-url|opened {url} to address it. {plain}
root-url|for reference here is {url}, {plain}
root-url|approve {url} if you agree? {plain}
root-pr|#{n} wants another reviewer, {plain}
root-pr|any update on pull {n}? {plain}
root-pr|pr #{n} should sort it out, {plain}
root-pr|updated pr{n} after feedback, {plain}
root-pr|is #{n} going out this afternoon? {plain}
root-pr|going through PR {n} at the moment, {plain}
reply-plain|same here, {plain}
reply-plain|adding detail: {plain}
reply-plain|i hit that as well - {plain}
reply-plain|what the customer told us: {plain}
reply-plain|to recreate, click around for a bit and eventually {plain}
reply-plain|the helpdesk agrees: {plain}
reply-chat|lgtm
reply-chat|thanks all
reply-chat|taking a look now
reply-chat|can someone paste the stack trace?
reply-chat|free after lunch if you'd like a hand
reply-chat|could it be the proxy again
reply-chat|doesn't reproduce for me either
reply-chat|slotting it in after the release freeze
reply-chat|we should write this up afterwards
reply-chat|shipped, keeping an eye on graphs
reply-chat|appreciate the heads up
reply-chat|missing some background, can you fill me in
reply-chat|watching this space :coffee:
reply-chat|holding off until the sprint review
reply-chat|tried again, identical result
reply-key|tracking issue is {key}
reply-key|see also {key}
reply-key|{key} was filed by me last week
reply-key|keep an eye on {key}
reply-url|change is here: {url}
reply-url|have a go with {url}
reply-url|the patch sits at {url}
reply-url|the remedy is in {url}
reply-pr|#{n} looks like the answer
reply-pr|see pull #{n}
reply-pr|pr {n} is the likely remedy
reply-pr|pull{n} still needs a green build
hedge-pr|#{other} is a different story, just so you know
hedge-pr|PR {other} has no bearing on this
hedge-pr|(ignore pull{other}, unrelated)
hedge-key|{other} sounds close but the root cause differs
hedge-key|not connected to {other}, separate defect
hedge-key|{other} resembled this at a glance but is something else
twokey|working on {key} in this thread; leave {other} out of it, {plain}
twokey|{plain}. that maps to {key}, while {other} concerned another matter altogether
twokey|only {key} is in play here, {other} is tracked on its own. {plain}
drift|unrelated question, who is running the next hack day
drift|switching gears: do we know the date for the summer retreat
drift|apologies for the tangent, was the staging database refreshed
drift|fyi the coffee machine on the third floor is broken again
drift|also somebody forgot a scarf in the meeting room
noise-root|pizza friday, add your order to the sheet
noise-root|welcome our new designer who joins tomorrow
noise-root|will the car park be open on the long weekend
noise-root|gentle nudge to book your holiday in the hr tool
noise-root|anybody have a hdmi adapter to lend
noise-root|building access is down for an hour at noon
noise-root|there are leftover cookies by reception
noise-root|can anyone suggest a decent desk lamp
noise-reply|thx
noise-reply|great
noise-reply|count me in
noise-reply|will be there
noise-reply|oh wow
noise-reply|wasn't me
noise-reply|done
noise-topic|why did we pick the current design for {entity}?
noise-topic|writing docs: how is {entity} supposed to work
noise-topic|a new hire is shadowing me on {entity}, any good reading?
noise-topic|how do other companies deal with {entity}
standup-head|team digest from {name}:
standup-head|end of week round up, {name}
standup-head|current work across the group ({name})
standup-head|{name} here with what's moving:
`;
