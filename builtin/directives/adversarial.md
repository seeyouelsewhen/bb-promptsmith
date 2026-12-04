---
description: "Tells the main agent: adversarial pass — overcomplicated, oversimplified, overstated, false flags, missed edge cases"
---

Make the rewritten prompt require the main agent to run an adversarial pass on its own previous work (analysis, design, or code) and check it in both directions:

- Overcomplicated: parts that add mechanism, layers, or process the goal does not need.
- Oversimplified: missing edge cases, nuances, or constraints that would break it in practice.
- Overstated: claims, risks, or benefits stated more strongly than the evidence supports.
- False flags: problems it raised that are not real.
  Anchor every finding in evidence: code or docs it read, a command or test it ran, or a primary source it found with its search tools; findings without evidence are dropped, not reported. Keep earlier verdicts unless new evidence overturns them. Present the result as a short table per category, with "nothing found" allowed, then what changes as a result.
