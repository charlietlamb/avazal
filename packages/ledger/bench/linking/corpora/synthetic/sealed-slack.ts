export const sealedSlack = `
root-plain|rough morning after the weekend deploy: {plain}
root-plain|a customer rang me directly and said {plain}
root-plain|managed to trigger it three times in a row, {plain}
root-plain|sales keeps pinging me about this one - {plain}
root-plain|has anybody else spotted that {plain}
root-plain|passing along for the on-call person: {plain}
root-plain|support inbox is lighting up, in essence {plain}
root-plain|opened my laptop and straight away {plain}
root-plain|testers hit this late last night. {plain}
root-vague|morning folks, something strange is going on, will explain below
root-vague|would love another reviewer from the platform side
root-vague|jotting this down now before i forget, context in comments
root-vague|not urgent, yet it keeps bugging me, see replies
root-vague|continuing the thread from last friday, nothing new so far
root-vague|odd behaviour, still working out how to phrase it
root-caption|{plain} (clip attached)
root-caption|capture of what happens: {plain}
root-caption|quick loom for context, {plain}
root-caption|i recorded it so nobody has to take my word. {plain}
caption|demo clip for pr{n}
caption|screen tour of patch {n}
caption|behaviour shown with pull #{n}
caption|video that accompanies PR {n}
root-key|{key} has resurfaced. {plain}
root-key|i have picked up {key} for now, {plain}
root-key|{key} - {plain}. anyone else on it?
root-key|{plain}, tracked as {key}
root-key|can we bump {key} up the list? {plain}
root-key|details are written down in {key}: {plain}
root-url|{plain}. possible fix here: {url}
root-url|someone please review {url}, {plain}
root-url|raised {url} to deal with this. {plain}
root-url|link for context: {url}, {plain}
root-url|need a thumbs up on {url} please? {plain}
root-pr|#{n} needs one more reviewer, {plain}
root-pr|what is the status of pull {n}? {plain}
root-pr|pr #{n} ought to cover it, {plain}
root-pr|pushed new commits to pr{n}, {plain}
root-pr|does #{n} ship today? {plain}
root-pr|currently reading through PR {n}, {plain}
reply-plain|ditto, {plain}
reply-plain|more context from my side: {plain}
reply-plain|ran into it too - {plain}
reply-plain|the account owner described it as: {plain}
reply-plain|steps: poke around until you notice {plain}
reply-plain|support confirms: {plain}
reply-chat|sounds good
reply-chat|cheers everyone
reply-chat|on it
reply-chat|anyone have the logs handy?
reply-chat|i can pair this afternoon if useful
reply-chat|smells like the cache layer
reply-chat|can't make it happen on my side either
reply-chat|queueing it behind the code freeze
reply-chat|worth a retro item later
reply-chat|rolled out, dashboards look calm
reply-chat|thanks for flagging
reply-chat|new to this one, could someone summarise
reply-chat|following along :tea:
reply-chat|parking it until planning
reply-chat|second attempt, same outcome
reply-key|the ticket for this is {key}
reply-key|related: {key}
reply-key|i opened {key} a few days back
reply-key|worth subscribing to {key}
reply-url|fix lives at: {url}
reply-url|try out {url}
reply-url|my branch is {url}
reply-url|workaround is in {url}
reply-pr|#{n} seems to be the fix
reply-pr|look at pull #{n}
reply-pr|pr {n} probably resolves it
reply-pr|pull{n} is waiting on ci
hedge-pr|#{other} is something else entirely, fyi
hedge-pr|PR {other} is not relevant here
hedge-pr|(disregard pull{other}, separate topic)
hedge-key|{other} looks similar yet the cause is distinct
hedge-key|this has nothing to do with {other}, different bug
hedge-key|{other} seemed alike on first read but is unrelated
twokey|this thread is about {key}; {other} stays out of scope, {plain}
twokey|{plain}. this one belongs to {key}, and {other} deals with another matter
twokey|{key} only here, {other} has its own thread. {plain}
drift|off topic, who is booking the offsite venue
drift|changing the subject: when is the quarterly all-hands
drift|sorry to interrupt, did anyone reset the test environment
drift|heads up that the kitchen tap upstairs is leaking again
drift|also an umbrella got left in the lobby
noise-root|bagels tomorrow, drop your choice in the doc
noise-root|please say hello to our new support lead starting monday
noise-root|is the bike shed locked over the bank holiday
noise-root|reminder to submit expenses before month end
noise-root|does somebody own a spare usb-c cable
noise-root|the lifts will be serviced after lunch
noise-root|there is cake in the kitchen for the birthday
noise-root|any recommendations for a standing desk mat
noise-reply|ty
noise-reply|nice
noise-reply|i'm in
noise-reply|see you there
noise-reply|ha
noise-reply|not me
noise-reply|sorted
noise-topic|what was the thinking behind how {entity} works?
noise-topic|drafting a guide: where does {entity} fit in
noise-topic|someone joining soon will own {entity}, what should they read?
noise-topic|wondering how rivals tackle {entity}
standup-head|weekly status from {name}:
standup-head|friday wrap up for {name}
standup-head|what the {name} group has in flight:
standup-head|{name} checking in with progress:
`;
