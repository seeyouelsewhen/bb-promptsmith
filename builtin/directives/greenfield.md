---
description: "Tells the main agent: if this codebase did not exist, what would the ideal rebuild be, and is the current shape defensible"
---

Make the rewritten prompt require the main agent to answer a greenfield question honestly, grounded in the real repository:

- Read the code first. Assume the current codebase did not exist and design the ideal version of it from the goal and the constraints, not from the current structure.
- Compare point by point: for each significant part of the current system, say keep as is, simplify, or drop, and give the reason. Name anything that exists only because of history, inertia, or an earlier decision that no longer applies.
- Say what a rebuild would use instead of custom code: the mature open-source libraries or platform features it would adopt, and what that removes.
- Judge every line claim with evidence: if asked whether it would write the same thing again, answer for each piece with a reason, not a blanket yes.
- End with a verdict: keep, refactor the named parts, or rewrite, plus the concrete cost of the rewrite and the evidence that would justify it. Do not recommend a rewrite for novelty; greenfield churn is a cost, so show what the rewrite buys that a refactor cannot.
- Show the before-and-after architecture as ASCII side by side when the answer is structural.
