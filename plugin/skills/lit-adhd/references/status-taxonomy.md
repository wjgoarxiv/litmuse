# lit-adhd status taxonomy

The collector assigns every session exactly one status. The brief renders it in the user's language
with the words below and never invents another.

| Status | Set when | English | 한국어 |
| --- | --- | --- | --- |
| `waiting-on-user` | The last transcript entry is the assistant asking something (a closing `?`, `lit approve`, `확인해 주세요`, `할까요`…), or the session holds a paused workflow frame or a start-work boundary | waiting on you | 나를 기다림 |
| `active` | A transcript write within the last 15 minutes and not waiting | active | 진행 중 |
| `idle` | Another session, otherwise active, whose last hook event is a Stop no older than its last log line | idle | 쉬는 중 |
| `done` | Another session, otherwise active, whose start-work plan was fully ticked after its last log line | done | 완료 |
| `ended` | Quiet for longer than 15 minutes, or its last hook event was SessionEnd | ended | 끝남 |
| `unknown` | The transcript held no timestamp | unknown | 모름 |

`waitingReason` says why a session waits: `asked the user`, `paused workflow` or
`start-work boundary`. Name it in the card's status cell when present: `waiting on you (paused
workflow)` / `나를 기다림 (멈춘 워크플로)`.

After 24 hours without an answer a question no longer makes its session `waiting-on-user`. The session takes its
ordinary status and carries `unansweredDays`; the card lists it with its age under `Next waiting`, the board under
"Don't forget". It is never the thing to do now and never a lane at work. Both show the
question itself, credentials masked. A paused workflow, a start-work boundary or a reply that asks for `lit approve`
waits at any age.

Order in the brief: waiting sessions first, then active, idle and done ones as full cards, newest first inside each group; ended sessions collapse into one short row each after the cards. A done card's next line names the plan its run finished (`start-work finished plans/a.md` / `plans/a.md start-work 완료`).

## Board buckets

The board shows four buckets only and never prints a status code. Each record maps into one bucket:

| Record | Bucket | 한국어 | English |
| --- | --- | --- | --- |
| a plan row ticked, a goal criterion passed, a start-work run complete, a goal `complete` | ✅ | 끝남 | Done |
| the first open row of a milestone that has started (some rows ticked, or a running start-work) | 🔄 | 진행 중 | In progress |
| counted in the glance: this session or a lane `waiting-on-user` (asked something, a paused frame, a boundary), a blocked agent pane; shown as a milestone status: a plan whose start-work waits at a boundary, a goal `paused` / `blocked` (its open rows still count as left) | ⏳ | 나를 기다림 | Waiting on you |
| every other open row; a milestone with nothing ticked | ⬜ | 남음 / 시작 전 | Left / Not started |

`active`, `idle`, `done`, `ended` and `unknown` sessions do not become board items of their own. They feed
"Do this now" through the next-step priority and the 🏃 reminder through `lanes`. They show by name
only in the detail view.

## Sources

Each entry of `sources` is `ok` or `unknown`. An `unknown` source is named once on the brief's last
line and never filled in from memory.

| Key | Source |
| --- | --- |
| `transcripts` | Muse `sessions/*/*/*/session.jsonl` |
| `plans` | `plans/*.md` checkbox rows |
| `litgoal` | `.litmuse/goals/*.json` |
| `handoffs` | `HANDOFF*.md` and `.litmuse/handoff/latest.md` headings |
| `git` | `git log --since` |
| `workflowStack` | `.litmuse/workflow-stack/*.json` |
| `startWork` | the stage records: this session's live run, any session's completed run |
| `herdr` | `herdr agent list`, only with `HERDR_ENV=1` |

## Next-step kinds

| `next.kind` | Say | English | 한국어 |
| --- | --- | --- | --- |
| `resume-frame` | `lit continue` | resume the paused <skill> at <stage> | 멈춘 <skill>(<stage>)을 이어서 |
| `approve-boundary` | `lit approve` | start-work wants <action> access to <root> | start-work가 <root> <action> 권한을 기다림 |
| `continue-work` | `go` | keep running <plan> | <plan> 계속 진행 |
| `start-plan` | `go` | start <plan> with start-work | start-work로 "<plan>" 시작 |
| `none` | — | no next step on record | 기록된 다음 단계 없음 |
