export const devSlack = `
root-plain|hey all, {plain}, anyone else seeing this or just me?
root-plain|ok so {plain}. pretty sure it wasn't like this last week
root-plain|support just pinged me: {plain}. looking into it but any hints?
root-plain|{plain} - customers are starting to complain, who owns this area
root-plain|quick q, {plain}. is this a known issue
root-plain|fyi {plain}. repro is easy, happens every single time
root-plain|not sure if bug or intended but {plain}
root-plain|someone told me {plain} again today :face_with_rolling_eyes:
root-plain|lowkey worried about this one, {plain}
root-vague|anyone around? got something odd to show you all
root-vague|need a second pair of eyes on something, details inside the thread
root-vague|can someone from the backend side look at this when free
root-vague|heads up, we have a customer escalation brewing
root-vague|ok this one is weird, more in thread
root-vague|bumping this from earlier, still unresolved
root-caption|{plain}, recording attached
root-caption|attaching a quick clip, {plain}
root-caption|here is what i mean: {plain} (video below)
root-caption|see the screen capture, {plain}
caption|walkthrough of PR {n}
caption|screen recording for PR {n}
caption|demo of pull request {n}
caption|clip showing the change from #{n}
root-key|{key} is still biting us: {plain}
root-key|for {key}, {plain}. do we have an eta?
root-key|reopening the discussion on {key} because {plain}
root-key|{key} update: {plain}. anyone want to pair on it
root-key|re {key}: {plain}. thoughts?
root-key|is {key} the right ticket for this? {plain}
root-url|{url} looks relevant, {plain}
root-url|can someone review {url}? context: {plain}
root-url|{plain}. this is the one: {url}
root-url|shipping {url} soon, background: {plain}
root-url|{url} <- fixes it afaict, {plain}
root-pr|has anyone looked at #{n} yet? {plain}
root-pr|bumping PR {n}, {plain}
root-pr|pr{n} is blocked on review, {plain}
root-pr|need eyes on pull request {n}, {plain}
root-pr|does #{n} actually solve it? {plain}
root-pr|ping on PR {n}: {plain}
reply-plain|yeah same here, {plain}
reply-plain|can confirm, {plain}
reply-plain|my customer also hit this: {plain}
reply-plain|reproduced locally, {plain}
reply-plain|this is what i see too: {plain}
reply-plain|adding detail: {plain}
reply-chat|lgtm
reply-chat|+1 on that
reply-chat|checking now :eyes:
reply-chat|i'll take a look after lunch
reply-chat|can you share a screenshot?
reply-chat|which env was that in?
reply-chat|works on my machine :shrug:
reply-chat|let me grab logs real quick
reply-chat|is there a flag we can flip in the meantime
reply-chat|thanks for flagging!
reply-chat|rolling back didn't help
reply-chat|this reminds me of last quarter's incident
reply-chat|we should write a test for it
reply-chat|sorry was in a meeting, reading up now
reply-chat|ack, adding it to my list for tomorrow
reply-chat|can we get a hotfix out today?
reply-key|related ticket is {key}
reply-key|tracked in {key}
reply-key|see {key} for context
reply-key|filed as {key} yesterday
reply-url|pr is here {url}
reply-url|{url} should cover it
reply-url|fix is up: {url}
reply-url|more context in {url}
reply-pr|i think #{n} touches that
reply-pr|see PR {n}
reply-pr|pr {n} has the fix i think
reply-pr|pull request {n} is in review
hedge-pr|btw not related to #{other}, different thing
hedge-pr|(this is not the same as PR {other} fyi)
hedge-pr|unrelated to pr{other} though
hedge-key|maybe like {other} but different
hedge-key|not the same as {other}, that was another thing
hedge-key|{other} is a different problem btw
twokey|{key} is the actual one here, {plain}. {other} is a separate thing, ignore that
twokey|this is about {key}; {other} comes up often but it's unrelated. {plain}
twokey|working on {key} (not {other}), tell me if they overlap. {plain}
drift|unrelated but is the vpn down for anyone
drift|also who is picking up the on-call swap on friday
drift|separate topic: team offsite poll is in #random
drift|did anyone order the new standing desks yet
drift|off topic, the coffee machine is broken again :sob:
noise-root|who is up for tacos at noon?
noise-root|reminder: all-hands moved to 3pm
noise-root|anyone have a spare usb-c charger i can borrow
noise-root|going to be out friday, ping me if anything is on fire
noise-root|congrats to the team on the launch :tada:
noise-root|has the wifi in the east room been flaky for others
noise-root|dentist tomorrow morning, will be late
noise-root|can someone approve my expense report
noise-reply|count me in
noise-reply|haha same
noise-reply|thanks, got it
noise-reply|will do :+1:
noise-reply|good luck!
noise-reply|no worries
noise-reply|i can cover that
noise-topic|can someone explain how {entity} works to the new hire?
noise-topic|writing docs about {entity}, who knows the history?
noise-topic|randomly curious, who built {entity} originally
noise-topic|any good blog posts on how other companies handle {entity}?
standup-head|standup notes from {name}:
standup-head|{name}'s update for the week:
standup-head|monday sync, {name} reporting:
standup-head|status roundup from {name}
`;
