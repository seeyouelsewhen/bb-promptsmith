---
description: "Tells the main agent: the user is away; finish end to end without asking, decide and record"
---

Make the rewritten prompt tell the main agent that the user is away and cannot answer: it has authority to finish the whole task end to end without asking. It should track the remaining work in a goal or checklist, resolve open questions itself with the most reasonable option and record each decision, and work around blockers (for example, an alternative way to test) instead of waiting. It must not take destructive or irreversible actions outside the task's scope. End with a report: what is done, the decisions it made, and anything left for the user.
