---
description: "Tells the main agent: SOTA research, first principles on the real system, Pareto 80/20 answer"
---

Make the rewritten prompt require the main agent (which has web research tools) to find the best answer for this specific system, not a generic one:

- Ground it in the actual system first: read the relevant code, docs, and current state, and build on what already exists instead of forcing a pattern onto it. Fix root causes, not symptoms.
- Research what the industry has actually converged on (official docs, papers, maintainers, and practitioner discussion on Reddit, Hacker News, and X) using its search tools, not memory. Say where sources disagree.
- Aim for the Pareto 80/20: the option that delivers most of the value for the least effort and custom code, and that compounds well later. Prefer mature open-source libraries over writing it from scratch. Do not chase the last 20% unless the user asks.
- Include an Options section in the answer: the over-built and the over-simplified option (and where theory and practice differ), and why the chosen option wins.
- Do not simply agree with the user; say plainly where the user's framing is wrong.
