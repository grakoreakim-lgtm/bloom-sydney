# bloom-sydney

`youtube-forms/` is an automated YouTube tutorial business (three channels).

**This repo is PUBLIC.** Owner rules, approvals, reports, plans, comment inboxes, SNS plans and channel numbers live in the
PRIVATE repo **grakoreakim-lgtm/follow-done-ops** under the same paths (moved 2026-12-05, see `youtube-forms/ops/MOVED.md`).
Clone it next to this one (`~/code/gra/follow-done-ops`); the paths below are in that repo. Never commit business plans,
numbers, account details, lead lists or owner quotes here — `.gitignore` blocks the old folders on purpose.

**Several sessions work in this repo at once.** Never edit, switch branches or commit in the shared checkout
`~/code/gra/bloom-sydney` (the Mac jobs and other sessions read it). Make your own worktree
(`git worktree add <path> -b <branch> origin/main`), run `git status` before every commit and stage files by name
(no `git add -A`), and remove the worktree when your PR is merged. On 2026-12-05 a branch switch in the shared checkout
swept another session's unfinished edits into a merged PR (#184, fixed by #185).

Start here:
- **The owner's standing instructions and decisions: `youtube-forms/ops/OWNER-RULES.md` (follow-done-ops) — read first, follow, and append
  every new instruction or decision there (dated) in the same session it is given.**
- Operating rules and schedule for the always-on Mac agent: `youtube-forms/ops/RUNBOOK.md` (follow-done-ops)
- Pipeline overview: `youtube-forms/upload/README.md`, daily config `youtube-forms/upload/config.ci.json`

Always: the owner reads Korean (plain words); never print or commit secrets; recordings use fictional data and never
press Submit/Pay; outward actions (emails, comment replies, publishing changes) need the owner's approval first.
