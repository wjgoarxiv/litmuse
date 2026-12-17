# LitMuse 참고 자료

[English](./reference.md) · **한국어** · [README로 돌아가기](../README_ko-KR.md)

처음 설치할 때는 몰라도 되는 내용을 모았습니다. 훅마다 하는 일, 상태 카드 뒤의 실시간 기록이 세션을 보여 주는 방식,
start-work 실행의 두 방식과 복원 지점, 계획 승인 때 거는 목표, 도우미 스킬, LitMuse가 Muse 자체 규칙 파일에 넣을 수 있는
짧은 블록, 그리고 모든 설정과 명령입니다.

## 훅

LitMuse에는 훅 10개가 있습니다. Muse는 사용자가 승인한 뒤에만 훅을 실행하고, 훅마다 선언된 명령에 코드 digest가
들어 있어서 업데이트로 훅이 바뀌면 승인을 다시 묻습니다.

| 훅 | 하는 일 |
| --- | --- |
| SessionStart | LitMuse 컨텍스트와 경로 표. 컴팩션 뒤에는 저장해 둔 인계 메모를 한 번 다시 넣고, 이 세션의 start-work 실행이나 lit-loop 목표가 진행 중이면 인계 메모를 읽고 지금 행을 이어 가라고 모델에게 한 번 알립니다. `litmuse style`로 고른 답변 스타일도 더합니다. |
| UserPromptSubmit | 맨 앞의 `lit` 활성화. 같은 경로가 이미 켜져 있으면 이어서 진행하고, 다른 경로면 전환하며, 맨 `lit`은 시작한 계획을 재개하고, `lit new`·`lit restart`는 새로 시작합니다. start-work 실행 중에는 `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause`, `lit resume`, `lit lane-finalize <lane>`, `lit cancel`에 직접 답하고, `lit-handoff auto`, `lit check-back`, `lit prune`, `lit invite @id`, `lit workflow`에도 답합니다. `lit` 작업 프롬프트에는 스킬 계획을 세우고, 그중 일곱 스킬의 핵심 단계를 싣고, 프롬프트의 말이 모양을 보여 주면 도우미 줄(탐색, 병렬, 대량, 검토) 하나를 붙입니다. `lit` 없는 프롬프트에는 제안 메모 하나를 붙이거나 아무것도 붙이지 않습니다. 제한 시간 110초(재실행 한 번분). |
| PreToolUse | lit-plan 동안 write_file·edit_file·apply_patch·delete_file 쓰기는 `plans/`와 `.litmuse/` 안으로 제한하고, 셸 명령은 읽기 전용만, 자식 에이전트는 읽기 전용 LitMuse 에이전트만 허용합니다. start-work 실행 중에는 실행 가드가 통과시키지 않는 단계를 건너뛰거나(`zero-touch`) 보관하고(`ask`), 비밀, 호스트 홈, 자격 증명을 출력하는 명령은 두 방식 모두에서 거절하며, `create_goal`은 `goal: native` 계획과 `yes goal`(또는 목표 질문에 한 `yes`)로 답한 뒤에 허용하고, 그 밖의 목표는 거절합니다. 모든 경로에서 쓰기가 Markdown이나 텍스트 글에 새로 더하는 부정문 몰림과 얼버무림 몰림을 검사합니다. |
| PostToolUse | 도구 기록. 편집이 새로 더한 한 줄 주석을 comment-checker에 넘기고, 쓴 글에는 lit-humanizer 참고 검사를 합니다. 카드의 단계를 옮기고(테스트 파일 작성, 체크한 행, 저장한 계획), 검사 영수증 게이트를 위해 코드 편집과 검사 실행을 기록하며, 첫 파일 변경 때 스킬 계획을 알리고, lit 세션에서 편집한 뒤에는 그 편집에 해당하는 검사만 더합니다. |
| PostToolUseFailure | 기록. |
| Stop | lit-plan 턴은 계획 파일이 생긴 뒤 끝나고, 같은 세션에서 2시간 안에 `go` 한 단어를 입력하면 그 계획을 start-work로 시작합니다. 승인된 start-work 실행은 멈출 때마다 한 번 판단합니다(계속, 마무리, 완료, 불가능). Done-when 검사는 90초까지이고, 묻지 않는 실행은 마무리 받은편지함 대신 보고서로 끝납니다. 계획한 스킬이 불려 오지도 건너뛰어지지도 않았으면 한 번 요청하고, 아래의 영수증·화면 점검 게이트와 자동 인계도 돌립니다. litgoal은 기준이 남아 있으면 이어 가되 진전 없이 연속 3번까지만 붙잡습니다. SessionStart가 받지 못한 컴팩션 뒤에는 첫 이어 가기 메시지에 인계 메모를 읽으라는 말이 함께 붙습니다. 같은 한 번의 붙잡기이고, 턴이 하나 더 생기지 않습니다. 제한 시간 100초. |
| PreCompact | Muse가 컴팩션하기 전에 `.litmuse/handoff/latest.md`를 씁니다. 도우미 안에서 일어난 컴팩션은 `child-<session>.md`에 쓰고 메인 메모는 건드리지 않습니다. 훅은 컴팩션을 요청하거나 턴을 시작할 수 없어서, 세션이 쉬는 동안 컴팩션되면 다음 메시지를 입력할 때 이어 갑니다(`litmuse doctor`에도 나옵니다). 그 전에 인계 메모를 받으려면 아래 `lit-handoff auto on <퍼센트>`를 씁니다. |
| SubagentStart | 자식 에이전트의 보고 형식. start-work 실행 중이면, 페이로드가 이름을 밝힌 자식 세션은 부모의 실행 가드를 따릅니다. |
| SubagentStop | 기록 줄. |
| SessionEnd | 기록 줄. |

### 턴 앞뒤의 검사

- **자동 인계.** `lit-handoff auto on <퍼센트>`(1-99, 기본값 없음), `off`, `status`. 프로젝트마다
  `.litmuse/handoff/auto.json`에 저장합니다. Stop 훅이 세션 로그에 있는 Muse의 컨텍스트 추정치를 읽고, 세션이 처음
  그 퍼센트에 닿으면 스냅숏을 저장한 뒤 인계 메모를 한 번 요청합니다. `on <퍼센트> compact`도 받지만 컴팩션은 하지
  못합니다. Muse에서는 훅이 컴팩션을 시작할 수 없어서, 메모 끝에 `/compact`를 입력하라는 안내가 붙습니다.
- **컨텍스트 압박.** Muse 세션 로그에 컨텍스트 한도로 실패한 모델 호출이나 컴팩션이 기록되면, 다음 프롬프트에서
  HANDOFF.md, 진행 중인 계획, 실행 기록을 다시 읽으라고 한 번 알립니다. 프롬프트나 답변에 같은 말이 있어도 울리지 않습니다.
- **검사 영수증.** `litmuse config receiptGate off|shadow|enforce`(기본 shadow). lit-loop, litwork, start-work에서
  코드를 고친 뒤 통과한 검사가 없으면 shadow는 `.litmuse/receipts/<session>.jsonl`에 남기고, enforce는 턴을 붙잡습니다
  (프롬프트마다 최대 두 번). `litmuse config verifyNudge on|off`(기본 off)는 검사 없이 끝나는 코드 편집 턴을 편집마다
  한 번 붙잡습니다. README만 고쳤거나, 알려진 검사가 없거나, 상태를 읽을 수 없으면 그냥 넘어갑니다.
- **화면 점검.** lit 턴이 브라우저가 그리는 파일(`.html`, `.css`, `.tsx`, `.vue` 등)을 고치면, 브라우저 점검
  (`npx playwright test`, `agent-browser`, `lighthouse`, `pa11y`, `cypress run`)이 통과하거나 답변에
  `Interface limitation: <이유>` 한 줄이 있을 때까지 붙잡습니다. 최대 두 번이고, 백엔드만 고친 턴은 붙잡지 않습니다.
- **화면 작업 모드.** 화면 요청은 말투에 따라 frontend-ui-ux를 build, polish, audit, harden 중 한 모드로 계획합니다.
  audit은 읽기 전용이라, 고쳐 달라는 프롬프트가 올 때까지 편집을 거절합니다.
- **편집이 부른 검사와 규칙 파일.** lit 세션에서 편집한 뒤에는 그 편집에 해당하는 검사(코드 검사, 화면 점검, 주석
  검사)만 알려 줍니다. `.muse/rules`, `.claude/rules`, `.cursor/rules`의 규칙 파일은 `alwaysApply: true`면 세션 시작 때,
  `globs:`가 있으면 처음 맞는 편집 뒤에 들어가고, 설명만 있는 규칙은 넣지 않습니다. Windows에서는 Git Bash 규칙이
  세션 시작 때 들어갑니다. 셸 단계가 방금 만든 Word, PowerPoint, PDF 파일은 다시 읽어 초안 흔적을 검사합니다.
- **최신 계획.** 세션 시작 때, 하위 폴더에서 시작해도 열린 행이 있는 가장 새 `plans/*.md`를 알려 줍니다. 이미 다른
  계획을 실행 중인 세션에는 알리지 않습니다.
- **워크플로와 다시 보기.** `lit workflow <작업>`(또는 `lit ultracode`)은 litmuse/* 도우미로 돌리는 방법을 제안하고,
  `yes`를 입력하기 전에는 아무것도 시작하지 않습니다(`LITMUSE_WORKFLOW=0`이면 제안을 끕니다). `lit check-back`은 저장된
  상태(실행, 계획, 목표)를 읽기 전용 턴으로 보고하고, 바뀐 게 없으면 "변화 없음" 한 줄로 끝냅니다. 이를 위한 타이머는
  `lit check-back schedule`을 입력한 뒤에만 만듭니다.
- **보관 알림.** `litmuse status --card --watch`는 보관된 단계마다 터미널 알림(OSC 9)을 한 번 보내 무엇이 기다리는지와
  `lit approve` / `lit deny`를 알려 줍니다. 아무것도 승인하지 않습니다. `litmuse config parkPing off`로 끕니다.
- **실행 중 도우미.** 이 Muse가 SubagentStart에 자식 세션 id를 한 번이라도 알려 준 뒤에는 start-work 실행 중에도
  `litmuse/lit-executor`를 시작할 수 있습니다. 자식의 호출도 실행 가드를 따르기 때문입니다. 그 전에는 다른 작업 자식처럼 보관됩니다.

PreToolUse가 지키는 계획 턴 허용 목록 전체는 README의
[계획 턴에서 할 수 있는 일](../README_ko-KR.md#계획-턴에서-할-수-있는-일)에 있습니다.

## 카드 뒤의 실시간 기록

Muse의 `/hud`는 고정 항목만 보여 주므로, 훅이 따로 실시간 기록을 남깁니다. 경로, 계획 진행, 실행 중인 자식
에이전트, 그리고 세션별 활동 상태(PostToolUse는 alive, Stop은 idle, SessionEnd는 ended)입니다.
`/lit-status`와 `npx @litfamily/litmuse status --card`로 봅니다.

- **다른 세션.** 카드는 같은 프로젝트의 다른 세션을 실행 중인 것부터 쉬는 것 순으로 보여 줍니다.
- **끝난 일.** 끝난 start-work는 1분 동안 done으로 두었다가 지웁니다.
- **herdr 창.** herdr 창 세션은 `<skill> · <pane>`으로 표시합니다.
- **업데이트.** 세션 시작 뒤 더 새 LitMuse가 설치되면 `restart to <버전>`을 띄웁니다.
  `litmuse update`는 먼저 npm 레지스트리를 확인합니다. 더 새 판이 있으면 그 버전과 `npx @litfamily/litmuse@latest update`를
  출력하고 종료 코드 1로 끝납니다. `--offline`은 확인을 건너뛰고 그렇게 했다고 말합니다. `doctor`의 버전 경고도 같은 줄을 적습니다. 평범한 버전(`1.2.3`, `1.2.3-beta.1`)만 답으로 치고, 그 밖의 값은 출력하지도 저장하지도 않습니다.

### 노을과 `--watch`

사람이 보는 터미널에서는 카드에 테두리가 생기고, 글이 쓰지 않는 칸에 노을을 그립니다. stdout이 터미널이고,
256색 이상(`COLORTERM`이 truecolor를 알리거나 `TERM`이 256색을 알림; 256색에서는 같은 카드를 가장 가까운 팔레트 색으로
그리고 24비트 이스케이프는 출력하지 않습니다)이고, `NO_COLOR`가 없고, `COLORFGBG`가 밝은 배경이 아니고, 폭이 64칸 이상일
때입니다. 256색에서 배경을 알리지 않는 터미널(기본 프로필이 밝은 macOS Terminal.app, `TERM_PROGRAM=Apple_Terminal`)은 글로만 된 카드를 유지합니다. `COLORFGBG=15;0`은 어두운 배경을 알리고, `LITMUSE_CARD=framed`는 무조건 카드를 그리며, `LITMUSE_CARD=plain`은 절대 그리지 않습니다. 그 밖의 경우와 파이프, `--json`에는 글로만 된 카드를 출력하되 터미널보다 넓은 줄은 없습니다(잘린 줄은 `…`로 끝남).
`litmuse status`는 `card: framed` 또는 `card: plain, <이유>` 한 줄을 출력하므로, 글 카드가 조용한 대체가 되는 일은 없습니다. 해는 자리가 나는 연속 세 줄 가운데 가장 아래에 놓이고,
자리가 없으면 카드가 늘어납니다. 창이 카드보다 낮으면 본문 아래쪽 줄부터 빠집니다.

항목마다 나오는 곳은 이렇습니다.

| 항목 | 출처 |
| --- | --- |
| 상태, 단계 줄, 개수 | 훅이 `.litmuse/workflow-stack/`에 남기는 워크플로 스택 |
| task와 criterion 게이지 | 계획에서 체크한 행, `.litmuse/goals/` |
| 레인과 시간 | SubagentStart와 SubagentStop이 남긴 단계 기록 |
| 스킬 칩 | 경로, 그리고 시작한 프롬프트의 스킬 계획(단계 기록) |
| 마지막 도구 | 호출이 끝날 때마다 쓰는 세션 장부, 15분 동안 |
| 도는 작업 | 가드가 통과시킨 셸 호출을 PreToolUse가 적고, PostToolUse와 PostToolUseFailure가 닫습니다. 오래되면 빠집니다. 하위 폴더에서 불러도 프로젝트 루트의 기록에 남습니다. 제어 문자는 빈칸으로 바꾸고, URL 안의 자격 증명, `-u user:password`, 비밀 이름의 쿼리 매개변수, 비밀 이름이 붙은 플래그와 헤더의 값(붙여 쓴 것과 리다이렉트로 읽는 것도), mysql `-p<값>`, `NAME=value` 대입, 토큰 꼴의 낱말은 가린 뒤 200자로 자릅니다 |
| `‖ waiting on you` | start-work 받은편지함이나 `WAITING-ON-USER:` 대기. 다음 프롬프트에서 지워집니다 |
| `ctx ~12%` | 게이지는 1퍼센트마다 움직입니다(채워지는 칸이 서서히 밝아지고, 둥근 끝은 8분의 1 블록으로 그립니다). Muse 세션 로그에 적힌 마지막 프롬프트 추정치. 모델 목록의 창 크기가 모두 같을 때만 비율로, 아니면 토큰 수로 적습니다 |
| 브랜치 | `.git/HEAD` |

Muse는 5시간, 주간 한도를 파일로 남기지 않으므로 카드에는 없습니다. 같은 세션 로그와 실행 기록에서 카드가 더하는 것은 이렇습니다.

- **모델과 프롬프트.** 모델과 추론 강도, 카탈로그의 창 크기가 하나로 같을 때는 `1m`이나 `<n>k`, 마지막 사용자 프롬프트는
  제어 문자를 빈칸으로 바꾸고 60자로 자른 것입니다.
- **턴 무게.** 아래쪽 테두리의 `turn +<tokens> · cache <n>%`로, 마지막 사용자 줄 이후를 합한 값입니다(`950`, `1.7k`,
  `1.2M`). 이번 턴에 사용량이 없으면 숨기고, 호스트가 캐시 필드를 보내지 않았거나 `usage_includes_cache`가 `unknown`이면
  캐시 비율만 숨깁니다.
- **기다림.** 열린 작업이 있고 보관된 단계가 있으면 `<n> parked`를 보여 줍니다. 열린 줄이 모두 `BLOCKED`나 `IMPOSSIBLE`일
  때 실행할 수 있는 보관 단계가 있으면 `paused · approval needed`, 아무것도 실행할 수 없으면 `paused · waiting on you`와
  윗줄의 `YOUR TURN`입니다. `WAITING-ON-USER:`로 시작하는 답도 다음 프롬프트까지 같은 표시를 겁니다.
- **조용한 도우미.** 10분 동안 활동이 없는 레인은 호박색으로 바뀌며 `quiet for 12m`과 `wake it?`가 붙습니다.
- **인계.** 이 프로젝트의 자동 인계가 켜져 있는 동안은 `handoff@60%`, 저장된 설정이 맞지 않으면 `handoff ⚠`입니다.
- **클럽.** `litmuse invite @id` 뒤에 `config club on`이면 카드는 금색이고 `★ club`이 붙습니다.
- **설정.** `config look`, `motion`, `accent`, `appearance`, `band`가 카드를 정합니다(`LITMUSE_CARD`, `LITMUSE_MOTION`,
  `LITMUSE_ACCENT`, `LITMUSE_HUD_APPEARANCE`가 있으면 그쪽이 이깁니다). 밝은 appearance는 테두리 장면을 끕니다.
  `NO_COLOR`, `TERM=dumb`, UTF-8이 아닌 로캘에서는 색 이스케이프를 내지 않고, `NO_COLOR`는 강제한 색 깊이보다 앞섭니다.
- **알림.** `config notify finish|finish+sound`는 계획이나 목표가 끝나면 `LIT complete · <detail>`을, 3분 이상 걸린 턴이
  끝나면 `LIT turn finished · <title> · <duration>`을 보내고, `finish+sound`는 터미널 벨을 더합니다. `config parkPing`은
  보관된 단계마다 알림 한 번을 보냅니다. 알림은 보내기 전에 먼저 기록하므로 재시도해도 두 번 가지 않고, 아무것도
  승인하거나 실행하지 않습니다.
- **증거.** `litmuse evidence [--tab criteria|lanes|gates] [--json]`은 목표 기준과 근거, 도우미 레인, 게이트 결과를
  평범한 글로 출력하며 아무것도 쓰지 않습니다.

알약과 게이지의 둥근 끝은 이 순서로 한 번 정합니다. `LITMUSE_GLYPHS`(`auto`, `round`나 `nerd`, `basic`이나 `square`)가 먼저이고,
다음은 `install --glyphs`로 `config.json`에 저장한 선택이며 SSH에서도 유지됩니다. `auto`일 때는 Windows Terminal, VS Code, WezTerm, Ghostty, kitty면 켜고, SSH면 끄고, 그 밖에는 시스템 글꼴 폴더에 아이콘(Nerd) 글꼴
파일이 있을 때 켭니다. 파일 이름만 최대 4000개, 세 단계 폴더까지 읽습니다. 설치 카드도 같은 규칙을 씁니다.

`litmuse status --card --watch`는 대체 화면을 쓰고 `q`, Esc, Ctrl+C, SIGTERM, SIGHUP이나 오류로 끝날 때 원래 화면을
되돌립니다. 기록은 많아야 1초에 한 번 읽고, 그사이에는 초당 8번 그리며 바뀐 줄만 보냅니다. 경로가 활성이고, 기록이
마지막으로 바뀐 뒤 세션이 멈추지 않았고, 최근 15분 안에 변화가 있었을 때만 움직입니다. 그 밖에는 프레임을 그리지
않습니다. `LITMUSE_MOTION=off`(또는 `reduced`)면 멈춰 있습니다. stdout이 터미널이 아니면 `--watch`는 카드를 한 번만
출력합니다.

## start-work 자동 실행

사용자가 `yes`, `lit start plans/<f>.md`, `go`로 시작한 start-work 실행은 키보드 앞에 아무도 없어도 끝나는 것을
목표로 합니다. 시작이 곧 그 순간의 계획에 대한 승인입니다. `Run charter:`와 `Scope roots:` 줄은 해시로 묶이므로,
시작 뒤에 고친 내용은 아무 권한도 주지 않습니다. 동의가 묶는 것은 이 권한 줄뿐입니다. 실행이 행을 체크하는 동안 행과
Done-when 검사는 바뀔 수 있고, 그런 줄이 없는 계획은 빈 텍스트의 해시를 일부러 저장합니다(나중에 charter 줄을 더하면
해시가 달라져 실행은 프로젝트 권한만 갖습니다).

### 실행 방식 둘: `autonomy`

`litmuse config autonomy zero-touch|ask`는 다음 start-work 실행이 허락할 수 없는 단계를 어떻게 다룰지 정합니다. 저장된
선택이 없으면 사용자가 시작한 실행(`yes`, `go`, `lit start plans/<f>.md`)은 `zero-touch`이고, 그 밖의 실행은 `ask`입니다.

- **`zero-touch`.** 실행이 시작될 때 LitMuse가 복원 지점을 기록한 뒤 로컬 단계를 모두 실행하고, 이것만 거절합니다.
  금지된 행동(push, publish, tag, 버전 올리기, 릴리스, 호스트 설정, LitMuse 설치), git 기록을 부수는 명령, run charter 밖의
  커밋, 비밀 파일이나 설정 파일, `.git`과 LitMuse 상태와 프로젝트 밖에 쓰는 일(허락한 쓰기 루트와 시스템 임시 폴더는
  제외), 셸로 곧장 넘기는 다운로드, `sudo`, 작업 자식 에이전트, 가드가 검사할 수 없는 도구입니다. 거절은 보관하지 않습니다.
  실행 기록이 건너뛴 단계(`skipped`, 최대 64개)로 남기고, 모델은 다시 시도하지 말라는 말을 듣고, 끝 보고서가 그것을
  나열합니다. 실행은 아래 `done` 판단으로 스스로 닫히거나, 보고서 하나(끝낸 줄, 이유가 붙은 막힌 줄, 줄이 바뀌지 않은 줄,
  건너뛴 단계, 복원 안내)로 스스로 끝나며, 답을 기다리는 것은 없습니다.
  가드는 셸이 읽는 방식으로 명령을 읽고(따옴표를 붙이고 이스케이프와 `$'..'`를 풀어서), 감싸는 명령(`nice`, `env`,
  `timeout`, `flock`, `xargs`, `time`, `su -c`), 패키지 실행기(`npx`, `pnpm dlx`, `yarn exec`, `npm exec`), 셸 본문
  (`bash -c`, `eval`, `env -S`, here-string, alias와 trap 본문, `find -exec`), 이 실행이 쓰거나 바꾼 스크립트(글자로 읽고,
  한 명령 안에서 쓰고 돌리거나 인터프리터로 파이프한 경우도 포함)를 꿰뚫어 봅니다. 풀 수 없는 모양(확장으로 만든 프로그램,
  preload나 loader 플래그, `GIT_SSH_COMMAND`나 `NODE_OPTIONS=--require` 같은 프로그램을 고르는 설정, zsh 글롭 한정자)은
  가드가 검사할 수 없는 호출로 건너뛰고, 업로드, 원격 복사, 레지스트리와 `gh` 쓰기, 비밀 읽기는 거절합니다. 한계: 악의적인
  코드를 막는 샌드박스는 아닙니다. 스크립트가 불러오는 다른 스크립트, 실행이 컴파일한 프로그램, 실행이 쓴 `conftest.py`나
  `pytest.ini`나 `sitecustomize.py`, 실행이 설정을 쓴 bare git 저장소는 따라가지 않고, 예전부터 있던 스크립트는 안에 무엇이
  들어 있어도 계속 실행됩니다.
- **`ask`.** 기본값은 보관이며, 아래 항목들이 그 방식을 설명합니다.
- **복원 지점**은 `.litmuse/snapshots.git`의 `refs/runs/<run id>` 커밋입니다. 비공개 bare 저장소에 비공개 인덱스로
  쓰므로 프로젝트 자신의 git(인덱스, ref, 훅)은 건드리지 않습니다. 무시된 파일(계획, 인계, 증거)도 담습니다. `.git`,
  `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, 5 MB가 넘는 파일, 자기 `.git`을 가진 폴더는 뺍니다.
  500 MB나 파일 50,000개를 넘는 프로젝트, git이 없을 때, 저장소를 쓸 수 없을 때는 복원 지점이 없고, 그 실행은 대신 묻고
  그렇다고 알립니다. 최근 실행 ref 다섯 개가 남습니다. 프로젝트 폴더에서 `litmuse restore <run id> [--exact]`를 실행하면
  저장해 둔 파일이 돌아오고, `--exact`는 그 뒤에 생긴 파일도 지우되 자기 `.git`을 가진 폴더 안의 것은 지우지 않습니다.
  저장소나 run id가 없으면 이유와 함께 종료 코드 1로 끝납니다.
- **두 방식 모두** 저장된 자격 증명이나 환경 전체를 출력하는 명령(`printenv`, 인자 없는 `env`나 경로로 부른 `env`,
  `export -p`, `declare -x`, 인자 없는 `set`, `gh auth token`, `gh auth status -t`, `git credential fill`, `cat .git/config`,
  환경을 출력하는 인라인 `python3 -c`나 `node -e`)는 거절하고 보관하지 않으므로 어떤 답으로도 다시 실행되지 않습니다.
  프로그램 인자로 넘기는 코드(`system()`이 든 `awk`, `e`가 든 `sed`, `perl -e`, 별칭이나 훅 경로가 든 `git -c`,
  `xargs … sh -c`, `ssh`, `tmux`)는 그 코드로 판단하고, 셸 확장으로 만든 프로그램이나 동사(`x=push; git $x`)는 건너뛰거나
  보관하며 실행하지 않습니다.

### 가드, 상태, 판단

- **보관되는 단계.** `ask`에서는 PreToolUse가 셸 단계를 하나씩 분류하고, 기본값은 보관입니다. 바로 실행되는 것은 읽기 전용 형태의
  읽기 명령, 계획의 Done-when 검사, 저장소 자체의 테스트와 검사 명령(`npm test`, `npm run test|check|lint|build|typecheck`,
  `node --test`, `pytest`, `cargo test`, `go test`, `make test`), 프로젝트 안 파일에 대한 스크립트 실행기(`node`, `python3`,
  `sh`), run charter 아래의 `git add`와 `git commit`입니다. 평범한 읽기도 실행됩니다. github.com에 대한 `gh api` GET,
  `gh pr list`, `gh pr view`, `gh run view`(`--hostname`, `HOST/OWNER/REPO` 꼴의 저장소, 다른 호스트의 URL은 X로 보관),
  `e`/`E` 없는 `ps`, `muse plugins validate <폴더>`, 허락된 폴더 안의 `git -C <폴더>` 읽기입니다. 프로젝트와 모든 Scope root
  밖을 읽는 명령은 `Scope roots:` 줄을 더하라는 안내와 함께 거절합니다. `npm run scan:*`은 검사로 돌고
  `npm run sync:*`은 B로 보관됩니다. `npm test`와 `npm run <이름>`은 그 폴더의 package.json이 스크립트를 선언했으면
  실행합니다(허락된 폴더 안의 `npm --prefix <폴더>`와, 경로가 허락 범위 안에 머무는 `-- 인자`도 같습니다). 이름이
  릴리스처럼 읽히거나(publish, release, deploy, version, push, tag, bump), 본문이나 pre/post 스크립트나 본문이 부르는
  스크립트(`npm run`, `npm test`, `npm-run-all`/`run-s`/`run-p`, 세 단계까지)에 npm·pnpm·yarn 뒤 낱말 publish, version,
  dist-tag가 있거나(`npm --version`, `npm run check:version`은 실행됩니다) git commit·push·tag·reset·clean·config,
  `gh … release`, `changeset publish|version`이 있으면 X로 보관됩니다. 선언되지 않은 스크립트와 가드가 따라갈 수 없는
  호출(패턴, `--prefix`, `-w`, `--filter`, `$npm_execpath`)도 전처럼 보관됩니다. 가드가 모르는 동사(`dd`, `tar`, `ln`, `chmod`, `truncate`,
  `install`, `patch`, `go run`, `cargo run`, `uv run`, `awk`)는 X로 보관되고, 작업 공간 안으로 향한 셸 리다이렉트도
  마찬가지입니다. 파일은 가드가 경로마다 검사하는 파일 도구로 씁니다. 가드가 통과시키지 않는 단계는 정확한 글, 폴더, 줄, 등급과 함께 보관되고, 모델은 다음으로 넘어가라는 말을 듣습니다.
  읽기만 하는 줄은 무엇을 하는지로 판단해 어떤 연결(`;`, `|`, `||`)로 이어져도 통과합니다. 읽기 명령의 glob은 펼쳐
  일치하는 파일마다 검사하고, 단순한 `for … in …; do …; done`은 항목마다 풀어 써서 모든 사본이 읽기만 할 때 실행합니다.
  단순한 `until|while <조건>; do <본문>; done` 기다림 반복문은 모든 부분이 읽기 동사나 git 읽기(`test`, `grep`, `tail`,
  `sleep`, `echo`)이고 `/dev/null` 말고는 리다이렉트가 없을 때 실행합니다. 쓰기, 프로그램, 테스트 실행, 겹친 반복문,
  `!`, `$(…)`, 백틱이 있으면 held로 남습니다.
  되돌릴 수 있는 로컬 단계는 묻지 않고 실행하고 실행 장부에 `step.ran_unasked`로 남깁니다: `git switch -c`,
  `git switch <b>`, `git checkout -b`, 새 경로로 가는 `git mv`, 그리고 닿는 경로가 모두 작업 공간 안의 새 경로인
  `touch`, `mkdir`, `cp`, `mv`입니다. `date`, `docker ps`, `docker images`, `docker system df`는 읽기입니다.
  B 등급은 이미 있는 경로에 하는 `touch`·`mkdir`, `.litmuse` 아래나 `(read)` Scope root 안의 새 경로입니다. X 등급은 push, tag, publish,
  버전 올리기, reset, clean, 모든 삭제, 덮어쓰기, 설치, 네트워크 도구, 모르는 git 하위 명령, 검사가 아닌 패키지 스크립트,
  모든 루트 밖의 것, charter가 덮지 않는 커밋입니다. held 단계(쓰기 명령의 glob, 단순 반복문 변수 밖의 `$`, `$(…)`,
  겹친 반복문과 읽기 말고 다른 일을 하는 기다림 반복문, `sh -c`, `eval`, `sudo`, 디코더, `bash_input`)는
  목록에만 오르고 다시 실행되지 않습니다. 비밀(홈 폴더에서 이름이 token, credential, secret, password, API key인 파일 포함), 실제 호스트 홈, `.git/hooks`, `.git/config`, 실행 상태 파일은 거절되고
  저장되지 않습니다. 작업 공간 밖의 실제 호스트 홈에 하는 셸 쓰기도 거절됩니다. 링크는 끝까지(16단계) 따라가며, 순환하거나
  더 긴 링크는 거절합니다. `dd of=` 같은 `이름=값` 피연산자의 값과 `git show HEAD:.env` 같은 `REV:경로` 피연산자와 `git show :.env`, `:0:.env` 같은 인덱스 피연산자도 경로로 검사합니다. 작업 공간 안팎에서 읽기 명령이 따옴표 없이 쓴 glob과 중괄호(`cat .env*`, `cat *.pem`, `cat .{env,x}`)는 폴더 목록으로 펼쳐 일치하는 파일마다 검사합니다. 펼칠 수 없는 glob(읽을 수 없는 폴더, `..`, `**`, 일부만 따옴표로 감싼 단어, 일치 256개 초과, `--include=*.mjs` 같은 옵션 단어를 뺀 나머지에서 일치하는 것이 없음, `[[:class:]]`·`[[=x=]]`·`[[.x.]]` 괄호)은 held입니다. 보호된 곳을 품은 폴더(홈 폴더, `/`)를 도는 기본 `search` 도구도 거절합니다. 비밀 파일 이름은 대소문자를 가리지 않고(`.ENV`, `ID_RSA`), 저장소 안의 `.npmrc`, `.netrc`, `.pypirc`도 비밀로 봅니다. 대상이 실행 상태(훅 상태 폴더, 작업 공간의 `.litmuse` 폴더, 그 세션 기록) 자체이거나 그것을 품거나 그 안에 있는 쓰기, 이동, 삭제는 거절하므로 `mv .litmuse x`와 `rm -rf .`도 거절됩니다. 이미 있는 폴더로 복사하거나 옮길 때는 그 안에 생길 파일로 검사하므로 `cp src/a.mjs .`는 새 경로로 보고 묻지 않고 실행합니다. 파일 도구도 같은 검사를 받습니다. 프로젝트 밖 패턴 파일을 쓰는 `grep -f`는 묶은 옵션(`-rf F`, `-rfF`)까지 held입니다. `sort`와 `file`의 옵션은 허용 목록으로 읽고, 묶은 짧은 옵션(`-uo F`)과 줄인 긴 옵션(`--out=F`, `--comp`)도 같게 봅니다. 목록 밖 옵션은 held입니다. 보호된 곳을 품은 폴더를 도는 재귀 읽기(`grep -r x ~`, `grep -r -eKEY ~`, `grep -d recurse`, `rg --files ~`, `find -L /`, `diff -r ~`)는 거절합니다. `-e`나 `-f`로 패턴을 주면 붙여 쓰든 떼어 쓰든 피연산자는 모두 경로로 봅니다. 어느 `.git` 폴더에 쓰는 것이든 거절하고, 작업 공간 밖에 있는 링크된 워크트리의 git 폴더도 마찬가지입니다. 봉인이 맞지 않는 기록도 옆의 기록 파일에서 `lit deny` 답을 모두 되살립니다. 읽을 수 없게 깨진 상태 파일은 계획 단계의 제한을 지키면서 보호된 곳 읽기(`read_file ~/.ssh/id_rsa`, `cat .env`)도 계속 거절합니다. `lit cancel`은 그 파일을 갈아 끼우고 실행을 끝냅니다. 멀쩡한 실행에서는 보관된 단계를 버리고 가드를 끕니다. BLOCKED 줄이 기다리던 단계를 `lit approve x`가 실행하면, 다음 Stop이 모델에게 BLOCKED: 줄을 지우고 그 줄을 끝내 체크한 뒤 넘어가라고 알립니다. 작업 공간 밖을 향한 쓰기 도구는 경로 경계로 보관됩니다. 읽기 명령에 숨은 쓰기와 실행도 따집니다. sed는 p, d, q, s
  스크립트만 읽기로 보고, w, W, r, R, e 명령과 s///w, s///e, `-f`는 held로 둡니다. system, getline, `|`, `>`가 든 awk와
  `rg --pre`, `rg --hostname-bin`, `sort --compress-program`, `git grep -O`, `+명령`을 붙인 `less`/`more`, `env`·`$ENV`·`input_filename`을 읽는 jq도 held입니다. `sort -o`, `uniq`의 두 번째 피연산자, `tree -o`,
  `git --output`, `find -fprint`는 그 대상에 쓰는 것으로 봅니다. cron, MCP 서버, 나중 Muse의 새 도구처럼 가드가 속을
  볼 수 없는 도구도 held입니다. 2000자를 넘는 단계는 거절하고 저장하지 않으므로, 어떤 호출도 실행 기록을 키울 수 없습니다. 가드는 닫힌 쪽으로 실패합니다. 실행 중에 읽을 수 없는 호출(너무 크거나 형식이 깨진 것)이나 검사할 수 없는 호출(실행 상태를 저장하거나 읽다가 난 오류)은 거절됩니다. Muse는 훅 출력을 16 KiB에서 자르므로, 주입하는 메시지는 JSON으로 바꾼 뒤
  UTF-8 12 KiB 안에 들어가게 하고, 수신함은 예산에 맞는 보관 단계만 보여 줍니다. 나머지는 "(N more parked, not shown)"으로
  개수만 적고, 다음 답이 재실행하는 목록에서도 빠집니다. 한도는
  B 32개, X 16개, 경로 16개입니다.
- **실행기 잔여 위험.** 프로젝트 안의 스크립트는 작성자가 쓴 일을 무엇이든 할 수 있고, push도 할 수 있습니다. 가드는
  스크립트가 하는 일을 읽을 수 없어서 그대로 실행합니다. test, check, lint, build, typecheck라는 이름의 패키지
  스크립트와 package.json이 선언한 npm 스크립트도 같습니다. 릴리스 낱말 검사는 스크립트 글만 읽으므로, publish하는 파일을
  부르는 스크립트는 그대로 실행됩니다. 프로젝트 밖 스크립트를 가리키는 실행기와 그 밖의 패키지 스크립트는 X로 보관됩니다. 가드는 넘겨받은 명령만
  읽기 때문에, 같은 스크립트가 상태 폴더의 `seal.key`를 읽어 봉인된 기록을 위조할 수도 있습니다. 재실행한 단계가
  `setsid`로 새 세션을 열면 프로세스 그룹을 벗어나므로, 100초에 그룹을 끝내도 그 프로세스에는 닿지 않습니다.
- **자식 레인.** BLOCKED: Muse가 SubagentStart 페이로드에 자식 세션을 적어 준다는 근거가 없어서, 자식의 도구 호출을
  실행에 묶을 수 없습니다. 실행 중에는 읽기 전용 `litmuse/*` 에이전트만 시작하고, 다른 `subagent_spawn`은 held로
  수신함에 오릅니다(묻지 않는 실행에서는 건너뜁니다). 페이로드가 자식 세션을 적어 주면 훅이 그 자식을 실행에 묶고, 이 설치가 SubagentStart가 자식 세션을 알려 준 것을 한 번 기록한 뒤(`$XDG_STATE_HOME/litmuse/host-facts.json`)에는 `litmuse/lit-executor`가 실행 안에서 시작할 수 있어, 자식의 호출도 실행 가드를 만납니다. 기록이 낡아 버린 도우미는 실행을 가진 세션에서 `lit lane-finalize <lane>`으로 닫습니다.
- **봉인된 실행 상태.** 실행 기록은 가드가 읽기도 쓰기도 거절하는 LitMuse 상태 폴더에 있고, 저장할 때마다 같은 폴더의
  키(`seal.key`, 권한 600)로 만든 HMAC이 붙습니다. 봉인이 맞지 않는 기록은 보관된 단계, 스냅샷, 경로, 허가를 모두 잃고,
  다음 승인 단어는 아무것도 실행하지 않은 채 그 사실을 알립니다. 수신함은 목록 이름과 보여 준 단계의 12자 digest를
  함께 보여 주고, 재실행은 그 digest와 맞지 않는 목록을 거절합니다.
- **Run charter.** `Run charter: commit on feat/qa in .`는 그 저장소의 그 브랜치에서 평범한 `git add <파일>`과
  `git commit`을 허락합니다. 브랜치는 호출할 때 `.git/HEAD`(워크트리면 `gitdir:`)에서 읽습니다. 프로젝트 밖 저장소는
  `git -C`로 가든 `cd`로 가든 쓰기 가능한 Scope root 아래에 있을 때만 해당합니다. `-F` 메시지 파일은 그 저장소, 프로젝트,
  임시 폴더 안에 있어야 합니다.
- **멈출 때의 판단.** `done`: 모든 줄에 체크가 있고 `## Done when` 검사(허용 목록, 셸 없음, 90초 한도, 시간 초과는 그 턴
  동안 기억)가 0으로 끝나고, 도는 레인이 없고 바깥 단계가 보관되지 않았을 때입니다(X 단계, 또는 동사가
  바깥으로 향하는 보류 단계: push, publish, tag, 네트워크 도구, 프로젝트 밖 삭제, 그리고 `nohup`, `timeout`, `if` 같은
  감싸는 명령이나 셸 키워드 뒤, `sudo`, `env`, `command`의 플래그 뒤, `( )`나 `{ }` 안, 돌고 있는 셸에 넣은 입력, `find -delete`/`-exec`. cron이나 MCP 서버 같은
  다른 도구의 보류 단계는 세지 않습니다). 실행은 한 문장으로 닫히고,
  미뤄 둔 단계가 셋까지면 그 이름을, 더 많으면 개수와 세션 장부 위치를 적습니다. `continue`: 다음 열린 줄을 알려 줍니다. `wrap-up`: 같은 계획 상태에서 재촉은 두 번까지, 그다음 받은편지함
  하나, 그 뒤로는 무언가 바뀔 때까지 조용합니다. `impossible`: 열린 줄이 모두 `IMPOSSIBLE:`이고 보관된 것이 없을 때입니다.
- **받은편지함**은 `WAITING-ON-USER:`로 시작합니다. 등급마다(X 먼저) 최근 보관 단계 8개를 번호를 붙여 줄임 없이 보여 주고,
  폴더는 프로젝트 루트와 다를 때만 적습니다. 나머지는 등급별 개수로, 보류된 단계는 이유별로 한 줄에 셉니다. 기다리는 줄,
  불가능한 줄, 30분 넘게 도는 레인을 적고, 답할 말은 `Answer with one of:` 아래 한 줄에 하나씩 둡니다. start-work의
  보관과 거절은 모두 `Not a crash: LitMuse's start-work guard stopped this call on purpose.`로 시작합니다. 받은편지함을 그리면 스냅숏이
  남습니다. `lit approve`는 보여 준 B 단계만 실행하고 보여 준 경로 권한을 줍니다. `lit approve x`(프롬프트 전체가
  정확히 이 글일 때)는 보여 준 X 단계도 실행합니다. 재실행 전에 다시 검사하고, 그 폴더에서 `/bin/sh -c`를 별도 프로세스 그룹으로
  돌리고, 끝나거나 100초가 지나면 그룹 전체(뒤에서 도는 자식까지)를 끊습니다. 시간 초과한 단계는 보관해 둡니다. 출력 끝부분은 신뢰할 수 없는 데이터라는 표시와 함께 모델에 갑니다.
  실패한 단계는 보관 상태로 남고, 같은 턴에 보관된 뒤쪽 단계만 멈춥니다. 다른 턴에 보관된 단계는 그대로
  실행하고, 답에 실패한 단계를 모두 적습니다. 30분보다 오래전에 그린 목록에 답하면 목록을 다시 그리기만 하고,
  다음 답이 그 목록을 실행합니다. 12시간 동안 다시 요청되지 않은 보관 단계는 실행 기록을 읽을 때 빠지고
  (`expired`에 개수를 남김), 경로 경계는 남습니다.
  `lit deny`는 보관된 단계를 모두 버리고 그 명령을 계속 거절합니다. `lit clear`(`lit 비우기`)는 held 단계와 경로까지
  목록을 비우되 아무것도 거절하거나 허락하지 않으므로, 같은 단계가 다시 보관될 수 있습니다(목록이 찼다는 안내가
  `lit deny` 옆에 함께 알려 줍니다). `lit skip-row [N]`는 N번 줄에
  `SKIPPED (lit skip-row):` 메모와 함께 체크를 넣습니다.
- **호스트의 빈틈.** Muse는 훅 글을 사용자에게 보여 주지 않습니다. 그래서 사용자에게 갈 글(완료 줄, 받은편지함, 불가능
  목록)은 "이 글을 그대로 답하고 멈추라"는 블록으로 모델에 갑니다. 자식 레인은 SubagentStart가 자식 세션 이름을 줄 때만
  실행에 묶입니다. 재실행에는 `/bin/sh`가 필요합니다.

## `lit` 없이 받는 제안

`lit`도 슬래시 명령도 없는 프롬프트에는 설치된 확장에 맞는 규칙이 있을 때만 메모가 붙습니다. `plot this csv`는
설치된 lit-scientific-visualization 사본을 "none of these"와 함께 알려 주고, 모델이 요청을 보고 정합니다. 핵심 스킬은
`lit` 경로에서만 권하고, 권할 규칙이 없으면 아무것도 붙지 않습니다. 코드 블록, 인라인 코드, 호스트 알림 안의 글은 읽지 않습니다. 규칙은 `plugin/hooks/lib/suggest.mjs`에 있고,
`test/fixtures/routing-eval`의 봉인된 held-out 절반에서 재현율 0.85 이상, 근접 오탐 0.10 이하일 때만 실립니다.
`npm run eval:routing`은 dev 절반만 채점합니다. held-out 절반은 sha256을 확인한 뒤 `node scripts/routing-eval.mjs heldout --record`로 한 번만 채점했고, `npm test`는 그 기록(`heldout-score.json`)과 digest만 읽습니다.

## 계획 승인 때 거는 목표

Muse는 세션마다 목표 하나를 둡니다. 모델이 `create_goal`로 걸고 `update_goal`로 닫으며, 직접 `/goal clear`로 끝낼 수도
있습니다. `goal: native` 줄이 있는 계획은 목표를 바로 묻습니다. 그 줄 없이 `## Done when` 검사만 있는 계획은
`Approve plan and start work? (yes / yes goal / no)`와 그 아래 `Goal on yes goal: /goal <목표>`로 묻습니다. `yes`는 작업만
시작하고, `yes goal`은 그 목표도 겁니다(실행 기록에 동의로 건 목표로 남습니다). 목표를 권하지 않은 질문에서 `yes goal`은
`yes`와 같게 동작합니다.

lit-plan이 쓴 계획에는 테스트 명령 하나를 적은 `## Done when` 블록이 있습니다(`- check: \`npm test\``). 계획을 저장하면
lit-plan이 `goal-propose.mjs`를 돌려, `goal: native` 계획이면 이 블록을
``Every row in plans/flag.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns [lit:4c7a9a52]`` 같은 목표 문장 하나로 바꿉니다. 판단하는
말("works", "잘 동작"), push나 publish만으로 된 성공, 짧은 테스트 허용 목록 밖의 명령, 500자를 넘는 문장은 거절하고,
검사를 한 번 돌려 목표가 아직 참이 아님을 확인합니다. 그러면 승인 질문이
`Approve plan, start work and set goal: /goal <목표>? (yes / edit / no)`가 됩니다. 목표를 걸 수 없으면
`Approve plan and start work? (yes / no)`가 되고, 그 아래에 `No goal set: <이유>` 한 줄이 붙습니다. 어느 질문이든
그 아래에 답 안내가 붙습니다. goal-propose가 빈 줄 다음에 찍어 주는 짧은 블록으로, 제목과 목표, 답마다 무엇이
일어나는지 적은 표(`yes`는 작업을 시작하고 목표를 겁니다, `edit`은 계획이나 검사를 고친 뒤 다시 묻습니다, `no`는
아무것도 시작하지 않습니다), 그리고 `Type the word alone.` 한 줄입니다. 모델은 이 안내를 사용자의 언어로 옮기지만 답
낱말은 영어 그대로 둡니다. 프롬프트 훅이 그 낱말을 정확히 맞춰 보기 때문입니다.

답할 수 있는 건 질문을 받은 그 세션뿐이고, 2시간 안이어야 합니다. 다른 세션에서 친 `yes`는 아무것도 시작하지 않고 `Approval not recorded for this session. Run: lit start plans/<f>.md` 한 줄을 보여 줍니다. 한 번 돌고 끝나는 `muse exec` 뒤에는 `lit start plans/<f>.md`로 계획을 시작하거나, 같은 세션을 다시 열어 `yes`라고 답하면 됩니다. 정확히 `yes`라고 답하면 두 가지가 한 번에 됩니다. 프롬프트 훅이 그 계획으로 start-work를 시작하고(직접
`lit start plans/<f>.md`를 친 것과 같은 시작입니다) 모델에게 그 목표를 걸라고 말합니다. 시작이 거절되면(다른 살아 있는
세션이 이미 그 계획으로 start-work를 돌리고 있거나, 열린 행이 없을 때) 아무것도 시작하지 않고 목표도 걸지 않으며,
`Work not started and no goal set: <이유>` 줄을 보여 줍니다. `no`는 아무것도 시작하지 않습니다. PreToolUse는 `[lit:…]` 꼬리표가 붙은 다른 목표를 모두 막으므로, `yes` 없이 생긴 LitMuse 목표는 없습니다.
내 목표가 이미 있으면 LitMuse는 그렇다고 말하고 건드리지 않습니다. 모든 행이 체크되면 Stop 훅이 모델에게 한 번
검사를 돌리고 0으로 끝나면 목표를 닫으라고 하며, `lit cancel`은 blocked로 닫습니다. 기록은 `.litmuse/goal/`에
(질문, 답, 소유) 남고, 아무도 답하지 않은 질문은 SessionStart가 치웁니다.

계획 없이 도는 lit-loop이나 litwork도 질문을 하나 받습니다. 프로젝트에 테스트 명령(`npm test`, `pytest`, `cargo test`,
`go test ./...`)이 있고 프롬프트에 목표가 있으면, 프롬프트 훅이 첫 활성화 때 테스트는 돌리지 않고 질문만 기록한 뒤
모델에게 첫 답을 ``Set goal for this lit-loop: /goal `npm test` exits 0 and this is done: <목표> [lit:4c7a9a52]? (yes / no)``
줄로 끝내라고 합니다. Muse는 훅 글을 보여 주지 않으므로 질문은 모델이 옮겨 적어야 보입니다. 다음 프롬프트에서 같은 세션이
정확히 `yes`라고 하면 목표가 걸리고 start-work는 시작하지 않으며, 다른 답은 질문을 버립니다. 요청이 `lit`, `lit-loop`,
`litwork`로 끝나도 같은 질문을 하고, 그 단어 앞의 말이 목표가 됩니다. 같은 경로를 다시 부를 때, `lit goal`, 계획,
`lit`만 친 경우, `lit continue`나 `lit resume`, 이미 열린 목표나 답을 기다리는 질문이 있는 세션에서는 묻지 않습니다.

읽기만 하는 스킬(lit-adhd, review-work, litresearch, 브레인스토밍 스킬 등)은 frontmatter에 `goal: never`가 있어 목표를
걸지 않습니다.

## lit 경로에 붙는 도우미 스킬

`lit` 뒤의 `+` 낱말(`lit +viz 결과 그려 줘`, `lit plan +research +ast`)은 경로 옆에 도우미 스킬을 붙입니다. 할 일 문장이
분명히 원할 때(차트, 다이어그램, 자료 조사, 코드 모양 검색)는 LitMuse가 알아서 붙이며, 코드 블록과 코드 조각, 인용은
읽지 않고 넘깁니다. 낱말 없는 `lit <할 일>`은 lit-loop로 돌고, 할 일에 맞는 스킬이 모두 계획에 들어갑니다. 경로가 맨 앞이고
도우미는 여덟까지이며, 블록은 3000바이트 안에 둡니다. 활성화 문맥에 각 스킬과 그 이유가 적히고, LitFamily
확장으로 옮긴 도우미는 설치 줄이 한 번 따라옵니다. 계획한 스킬은 모두 필수입니다. `read_skill`로 불러오거나
`SKIP <skill>: <이유>` 줄에 적을 때까지 Stop 훅이 턴을 한 번 붙잡습니다. 호스트 확인이 아직 남았습니다. Muse가
마지막 답을 Stop 페이로드의 어느 필드에 싣는지 확인되지 않아 훅이 알려진 이름을 모두 읽고, 어느 필드도 차 있지 않으면
SKIP 줄을 보지 못해 한 번 붙잡는 것이 검사의 전부가 됩니다.

`review-plan plans/<slug>.md`, `lit review plan`, `/review-plan`은 review-work를 계획 검토 모드로 고정해 읽기 전용으로
엽니다. 계획 검토에는 실행 분담 점검이 들어갑니다. 계획에 `Orchestration: single lane`이 있거나, 의존 행렬과
Executors, Isolation, Concurrency, Hand-back, Watchdog, Courier rows, Guard notes를 담은 `## Orchestration` 절이 있어야 하며,
`check-plan.mjs --check`가 이를 검사합니다.

에이전트, 알림, 다른 세션이 Muse를 거쳐 전한 글(system-reminder, task-notification, 팀원, 세션 간 메시지 블록)은 경로,
답하는 말, 제안을 읽기 전에 걷어 냅니다. 태그는 Muse가 쓰는 소문자로만 맞춥니다. 호스트 블록은 닫는 태그가 있어야
걷어 내고, 끝까지 걷어 내는 것은 닫히지 않은 에이전트나 세션 메시지뿐입니다. 그래서 사용자가 직접 쓴 태그
(`<Notification />`)는 남습니다.

## Muse 자체 규칙 파일의 짧은 블록

Muse에는 자기만의 사용자 규칙 파일 `~/.config/muse/AGENTS.md`(`$XDG_CONFIG_HOME`이 있으면
`$XDG_CONFIG_HOME/muse/AGENTS.md`)가 있고, 신뢰하는 작업 폴더인지와 상관없이 세션이 시작될 때마다 사용자 범위 규칙으로
읽습니다. 자세한 안내는 이미 LitMuse 훅이 싣고 있으므로 이 파일에는 기본 원칙만 짧은 블록으로 넣습니다.

블록에 담기는 내용은 네 가지입니다. `lit`는 LitMuse의 활성화 단어라는 것, 계획과 핸드오프가 있는 곳, 사용자의 명시적인
동의 없이는 push·publish·tag·버전 올리기를 하지 않는다는 것, 테스트가 통과하고 바뀐 화면이나 동작을 실제로 확인한
뒤에만 끝났다고 말한다는 것입니다.

**넣을지는 사용자가 정합니다.**

| 실행 | 블록은 어떻게 되나 |
| --- | --- |
| 터미널에서 설치 | 한 번 묻습니다. 기본값은 예이고, 아니요는 기억합니다 |
| `--yes`를 준 설치 | 넣습니다 |
| 터미널도 `--yes`도 없는 설치 | 절대 쓰지 않습니다 |
| `--no-agent-file` | 이번 실행만 건너뜁니다 |
| `npx @litfamily/litmuse config agentFile off` | 블록을 바로 지우고 꺼 둔 상태로 둡니다 |
| `config agentFile on` | 다시 넣습니다 |

**사용자 글은 그대로 남습니다.** `<!-- litfamily:litmuse:start … -->`와 `<!-- litfamily:litmuse:end -->` 사이의 줄만
LitMuse의 것입니다.

- **바이트 그대로.** 블록을 지우면 파일이 원래대로 돌아오고(블록 때문에 새로 만든 파일이면 파일도 지웁니다), Windows
  줄바꿈은 유지됩니다.
- **백업.** 블록을 처음 넣을 때 원본 사본이 `~/.local/share/litmuse/backups/`에 한 부 저장됩니다.
- **건드리지 않는 파일.** 심볼릭 링크, UTF-8이 아닌 파일, 짝이 맞지 않는 마커는 건드리지 않고 알려 줍니다.
- **길이.** Muse는 규칙 파일을 32,000바이트에서 잘라 읽으므로, 그 이상 긴 파일에는 설치기가 아무것도 쓰지 않고
  `doctor`가 블록이 읽히지 않는다고 알려 줍니다.
- **상태.** `doctor`와 `status`는 상태를 `present`, `stale`, `absent`, `malformed`, `off` 중 하나로 보여 줍니다.
- **`/rules import`.** Muse에서 `/rules import`로 파일을 덮어쓰면 블록도 함께 사라지는데, `install`을 다시 실행하면
  돌아옵니다.

## 명령과 설정

설정은 명령 하나에 모여 있습니다. `npx @litfamily/litmuse config`는 키마다 지금 값, 고를 수 있는 값, 바뀌는 것을
보여 주고 아무것도 쓰지 않습니다. `config <키> <값>`은 하나를 바꾸고 `KEY: value`를 출력합니다. 키나 값이 틀리면
64로 끝나고 아무것도 바꾸지 않습니다.

| 키 | 값 | 바뀌는 것 |
| --- | --- | --- |
| `autonomy` | zero-touch, ask | 다음 start-work 실행: 금지 목록만 막을지, 확인할 수 없는 일을 세워 둘지 |
| `agentFile` | on, off | Muse 규칙 파일의 블록, 바로 |
| `look`, `motion`, `glyphs` | auto/framed/plain, full/subtle/off, auto/round/square | 카드. `LITMUSE_CARD`, `LITMUSE_MOTION`, `LITMUSE_GLYPHS`가 있으면 그쪽이 이깁니다 |
| `accent`, `appearance`, `band` | cyan/violet/pink/orange/green/amber, auto/dark/light, on/off | 카드 강조색, 터미널 밝기 힌트, 작업 사이에 카드를 숨길지 여부 |
| `style` | eli5, asd-ste100, off | 다음 세션 시작부터 답 스타일 |
| `receiptGate`, `verifyNudge`, `parkPing`, `notify` | "턴 앞뒤의 검사" 참고, `notify`: off/finish/finish+sound | 턴 끝 확인, 대기 알림(`on`/`osc777`/`off`), 완료 알림 |
| `mark` | on, meta, off | 확장 엔진이 만든 파일: 보이는 표시와 메타데이터, 메타데이터만, 둘 다 없음. 다음 세션 시작부터 모델이 엔진마다 `LITCLAUDE_MARK=<값>`을 붙여 실행 |
| `club` | on, off | 초대 뒤 카드의 클럽 모양 |
| `permissionMode` | safe, balanced, yolo | Muse에는 아무것도 쓰지 않고 Muse 플래그만 알려 줍니다(`muse --approval-mode on-request`, `muse --yolo`) |
| `autoHandoff` | off, 1-99 | 이 프로젝트의 핸드오프 퍼센트, `lit-handoff auto`와 같습니다 |
| `autoUpdate`, `attribution` | off (host-no) | 업데이트하면 훅 승인을 다시 물으므로 스스로 업데이트하지 않습니다. Muse는 공동 저자 줄을 넣지 않습니다 |

`install --permission-mode safe|balanced|yolo`는 고른 값을 저장하고 Muse 플래그를 출력합니다. Muse 권한 설정은
쓰지 않습니다.

다른 명령:

- `litmuse prune [--json]`은 이 프로젝트에서 Muse가 세션마다 읽는 파일(AGENTS.md, 규칙 폴더, Muse 규칙 파일,
  `~/.claude/CLAUDE.md`)을 토큰 어림값, 저장소 경로만 되풀이하는 목록 줄, 린트가 맡을 수 있는 규칙과 함께 보여
  줍니다. 읽기만 합니다. 프롬프트 전체가 `lit prune`이면 같은 보고가 대화에 들어옵니다.
- `litmuse sessions [--json]`은 이 프로젝트의 살아 있는 세션을 최신순으로, start-work를 돌리는 세션과 함께 보여 줍니다.
- `litmuse invite [@id]`는 초대한 사람을 이 컴퓨터에만 기록합니다. 아무것도 보내지 않고 첫 초대자를 지킵니다.
  프롬프트 전체가 `lit invite @id`여도 같습니다.
- `litmuse agent-file project [--dir <경로>]`는 저장소 AGENTS.md에 표시된 LitFamily 블록을 넣거나 새로 고칩니다.
  lit-init이 이 명령을 실행합니다.
- `litmuse public-read <https url> [--json]`은 공개 페이지 하나를 보호된 fetch로 읽습니다. 성공하면
  `PUBLIC_READ_PASS`와 본문, 로그인 벽·챌린지·없음·요청 제한·오류면 `PUBLIC_READ_STOP: <상태> <이유>`입니다. 쿠키는
  보내지 않습니다. litresearch가 인용할 페이지에 씁니다.
- `litmuse workflow-check [--json]`은 Muse가 lit 워크플로를 돌릴 준비가 됐는지(플러그인, 훅, 에이전트 승인) 알려
  줍니다. 아무것도 승인하지 않습니다. `litmuse workflow-stage <family> <stage>`는 카드에 보일 단계를 정합니다.
- `litmuse extensions prune-versions`는 Muse가 확장마다 사본 하나만 둔다는 것을 알려 줍니다. LitMuse가 옆으로 옮긴
  사본은 백업입니다(`extensions prune-backups`).
- `litmuse path`는 설치된 플러그인 폴더를 한 줄로 보여 줍니다. 설치되지 않았으면 설치 줄을 내고 0이 아닌 상태로 끝납니다.
  `litmuse run -- <muse 인자>`는 설치 뒤에 Muse를 그 인자로 시작합니다. `litmuse --dry-run run -- <muse 인자>`는 그 명령만
  출력하고 아무것도 시작하지 않습니다. `--dry-run=true`, `=1`, `=yes`는 `--dry-run`과 같고, 그 밖의 값은 64로 끝나며 아무것도 쓰지 않습니다.
- `litmuse evidence [--tab criteria|lanes|gates] [--json]`은 열린 목표의 기준과 근거, 도우미 레인(조용한 레인 경고 포함),
  최근 게이트 결과를 읽기 전용으로 보여 줍니다.
- `litmuse restore <run id> [--exact]`는 묻지 않는 실행이 시작될 때의 모습으로 프로젝트를 되돌립니다([실행 방식 둘](#실행-방식-둘-autonomy)).
  run id는 그 실행의 끝 보고서에 있습니다.
- `litmuse why "<프롬프트>"`는 프롬프트(80자까지), 경로, 그 경로를 고른 규칙, 차선 후보, 스킬 계획을 출력하고 아무 상태도
  쓰지 않습니다. 빈 프롬프트는 종료 코드 2입니다. 내가 거절했거나("PPT 말고") 이미 있거나 물어보기만 한("만들어 줄 수 있어?")
  결과물은 셈에 들어가기 전에 따로 빼 둡니다.
- `litmuse doctor`는 이 패키지에 대해 오프라인으로 `OFFICIAL_BUILD` 한 줄을 출력하고, 이름이 바뀐 사본에는
  `OFFICIAL_BUILD_WARNING`을 더합니다. `npm install -g @litfamily/litmuse`는 설치 줄만 출력하는 postinstall을 돌리고
  아무것도 쓰지 않습니다.
- 옛 명령 이름 `init-deep`과 `korean-ai-slop-remover`는 `lit-init`과 `lit-humanizer`를 엽니다. Muse에는 플러그인 마켓이 없어
  설치기가 유일한 경로이고, 마켓 사본 때문에 훅이 두 번 실리는 일은 없습니다. 세션이 시작될 때 7일 동안 쉰 세션 파일은 영수증,
  저널, 인계와 함께 `archive/sessions/<hash>/`로 옮겨집니다.

## Muse 앱

LitMuse는 패키지 하나만 내고 별도의 앱판은 없습니다. Muse 앱의 사이드챗이 lit 스킬을 불러왔으므로 `/lit-brainstorm`처럼
이름을 부른 스킬은 앱에서도 동작합니다. 앱의 훅은 확인하지 않았으므로 훅이 하는 일은 모두 터미널의 몫입니다. `lit` 경로와
스킬 계획, 복원 지점이 있는 실행 가드, 계획 제한, 인계 메모, 상태 기록입니다. 앱에는 LitMuse 옵션 편집기가 없으므로
터미널에서 `litmuse config`를 씁니다. `litmuse doctor`의 `app` 줄도 같은 말을 합니다.
