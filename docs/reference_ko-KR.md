# LitMuse 참고 자료

[English](./reference.md) · **한국어** · [README로 돌아가기](../README_ko-KR.md)

README가 짧게 줄인 내용이 모두 여기 있습니다. 시작하는 방법, 설치가 쓰는 곳, 카드, 핸드오프, 긴 실행, 확장, 훅마다 하는 일,
그리고 모든 설정과 명령입니다.

## 목차

- [시작하는 방법](#시작하는-방법)
- [들어 있는 것](#들어-있는-것)
- [설치가 하는 일](#설치가-하는-일)
  - [설치 질문](#설치-질문)
  - [설치 옵션](#설치-옵션)
- [더 많은 화면](#더-많은-화면)
- [상태 카드](#상태-카드)
  - [둥근 끝](#둥근-끝)
- [자동 핸드오프](#자동-핸드오프)
- [확장](#확장)
- [lit 한 턴의 안쪽](#lit-한-턴의-안쪽)
- [스스로 끝나는 긴 실행](#스스로-끝나는-긴-실행)
- [계획 턴에서 할 수 있는 일](#계획-턴에서-할-수-있는-일)
- [알아서 쓰는 스킬과 도우미](#알아서-쓰는-스킬과-도우미)
- [훅](#훅)
  - [턴 앞뒤의 검사](#턴-앞뒤의-검사)
- [카드 뒤의 실시간 기록](#카드-뒤의-실시간-기록)
  - [노을과 `--watch`](#노을과---watch)
- [start-work 자동 실행](#start-work-자동-실행)
  - [실행 방식 둘: `autonomy`](#실행-방식-둘-autonomy)
  - [가드, 상태, 판단](#가드-상태-판단)
- [`lit` 없이 받는 제안](#lit-없이-받는-제안)
- [계획 승인 때 거는 목표](#계획-승인-때-거는-목표)
- [lit 경로에 붙는 도우미 스킬](#lit-경로에-붙는-도우미-스킬)
- [Muse 자체 규칙 파일의 짧은 블록](#muse-자체-규칙-파일의-짧은-블록)
- [명령과 설정](#명령과-설정)
- [Muse 앱](#muse-앱)
- [업데이트와 제거](#업데이트와-제거)
- [문제 해결](#문제-해결)
- [안전](#안전)

## 시작하는 방법

**간단하게.** 평소처럼 요청을 쓰고, 앞이나 끝에 `lit`을 붙입니다.

```text
src/dates.js의 날짜 파싱 버그 고쳐줘 lit
```

Muse가 목표를 정하고, 실패하는 테스트를 쓰고, 버그를 고치고, 결과를 확인한 뒤 무엇을 확인했는지 알려 줍니다. 웬만한 작업은 이것으로 충분합니다.

앞에 붙이든 끝에 붙이든 똑같이 동작합니다. `lit`이 맨 끝에 오면 그 앞의 말이 할 일이 되므로, `로그인 버튼 고쳐줘 lit`도 `lit 로그인 버튼 고쳐줘`처럼 "로그인 버튼 고쳐줘"를 목표로 삼아 목표 질문을 합니다. 실행 단어 두 개도 마찬가지입니다. `로그인 버튼 고쳐줘 lit-loop`는 lit-loop을, `--json 플래그 추가해줘 litwork`는 litwork를 앞에 붙였을 때와 똑같이 실행합니다.

스킬을 이름으로 불러도 됩니다. `/lit-team 마이그레이션 나눠서 해줘`(또는 `/litmuse:lit-team …`)라고 쓰면 그 이름으로 배너와 카드가 켜집니다. `/lit-team 마이그레이션 나눠서 해줘 lit`이나 `/lit-team 으로 마이그레이션 나눠줘 lit`처럼 끝에 `lit`을 붙이면 LitMuse가 그 스킬의 지침도 Muse에 전달합니다. `/rules`만 쓰면 Muse의 자체 명령이므로, 스킬은 `/litmuse:rules`로 부릅니다.

**본격적으로.** 큰 작업은 한 단계씩 밟아 갑니다. 단계마다 남긴 파일을 다음 단계가 읽고, 필요 없는 단계는 건너뛰어도 됩니다.

| 단계 | 입력 | 하는 일 |
| --- | --- | --- |
| 1. 넓게 보기 | `lit brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 몇 개로 추립니다 |
| 2. 구체화 | `lit interview <아이디어>` | 목표가 분명해질 때까지 Muse가 질문합니다 |
| 3. 계획 | `lit crucible <접근법>` 또는 `lit plan <작업>` | crucible은 접근법의 약점부터 파고든 뒤 계획으로 넘기고, lit-plan은 `plans/<slug>.md`에 단계를 적고 승인을 묻습니다 |
| 4. 실행 | 계획에 `yes`, 또는 `/start-work` | 계획을 한 줄씩 테스트와 함께 진행합니다. 계획 없이 바로 하려면 `lit <작업>`이 lit-loop를 돌립니다 |
| 5. 검토 | `lit review` | 다섯 갈래로 검토하고 발견한 문제부터 알려 줍니다 |
| 6. 넘겨주기 | `lit handoff` | 만든 것, 확인한 방법, 남은 일을 파일로 남깁니다 |

**하고 싶은 일마다 입력할 말.** 대부분은 `lit <할 일>`이면 충분합니다.

| 하고 싶은 일 | 입력 | 얻는 것 |
| --- | --- | --- |
| 일을 끝내고 확인까지 | `lit <할 일>` | 실패하는 테스트, 수정, 확인, 짧은 보고 |
| 만들기 전에 계획부터 | `lit plan <할 일>` | `plans/`에 쓴 계획. `yes`라고 답하기 전에는 코드를 고치지 않습니다 |
| 계획을 시작 전이나 도중에 따져 보기 | `lit crucible` | 계획이 무너질 만한 이유들, 실행 중이라면 `CONTINUE`, `FIX`, `STOP` 중 하나의 판정 |
| 계획을 혼자 돌게 두기 | 그 계획에 `yes` | 계획 전체를 처리한 뒤 보고서 하나 |
| 막연한 생각 정리하기 | `lit interview <아이디어>` | 목표가 분명해질 때까지 이어지는 질문 |
| 한 일을 검토받기 | `lit review` | 다섯 갈래의 검토, 문제부터 |
| 궁금한 것 조사하기 | `lit research <질문>` | 출처가 달린 답 |
| 오늘은 여기까지 | `lit handoff` | 만든 것, 확인한 방법, 남은 일을 적은 파일 |
| 지금 뭘 하면 되는지 알기 | `lit now` 또는 `lit adhd` | 이 세션이 어디쯤인지와 내가 할 일. 새 세션에서는 이어서 할 일 하나 |
| 모든 세션 한눈에 보기 | `lit now 자세히` | 막대와 남은 일, 잊지 말 것을 모은 보드와 세션별 요약 |

**경로를 고르는 낱말.** 프롬프트를 `lit`으로 시작합니다. `lit`만 쓰면 작업에 맞는 스킬을 모두 챙긴 lit-loop가 돌고, 뒤에 붙는 낱말이 경로를 고릅니다: `lit plan`, `lit review`, `lit review plan`, `lit research`, `lit debug`, `lit handoff`, `lit now`, `lit humanize`.

`lit` 뒤에 `+viz`, `+research` 같은 `+` 낱말을 붙이면(`lit +viz 결과 그려 줘`) 경로 옆에 도우미 스킬이 붙습니다. 일이 분명히 그걸 원할 때는 LitMuse가 알아서 붙이고, 경로 옆에 최대 여덟 개까지 붙습니다.

**계획에서 작업으로.** 계획이 마음에 들면 `/start-work`로 한 줄씩 테스트와 함께 구현합니다. 열린 계획이 여럿이면 `/start-work order-page`처럼 이름을 붙이세요. 계획이 테스트 명령을 적어 두면 승인 질문이 Muse 목표도 함께 권합니다: `Approve plan and start work? (yes / yes goal / no)`. `yes`는 작업만 시작하고, `yes goal`은 목표도 겁니다. 그 목표는 모든 행이 체크되고 그 명령이 0으로 끝나면 닫힙니다. `goal: native` 줄이 있는 계획은 `Approve plan, start work and set goal: /goal …? (yes / edit / no)`로, 테스트 명령이 없는 계획은 `Approve plan and start work? (yes / no)`로 묻습니다. 승인하기 전에 `review-plan plans/<slug>.md`를 치면 각 행을 누가 맡는지까지 포함해 계획을 읽기 전용으로 검토합니다. 끝내기 전에 `lit handoff`, 다음에는 `lit now`가 지금 할 일을 알려 줍니다.

이렇게 시작한 실행은 복원 지점을 저장한 뒤 아무것도 묻지 않고 끝까지 갑니다. 하는 일과 다시 묻게 하는 방법(`config autonomy ask`)은 [스스로 끝나는 긴 실행](#스스로-끝나는-긴-실행)에 있습니다.

세 줄로 줄이면 계획 세션은 이렇게 흘러갑니다.

```text
입력      lit plan a tiny todo app
동작      lit-plan을 불러와 저장소를 읽고, 작업 순서와 확인 기준을 plans/todo-app.md에 씀
마무리    "Approve plan and start work? (yes / yes goal / no)"
```

턴은 이 질문에서 끝나고, `yes`(또는 `go`, `/start-work`)를 입력하면 구현이 시작됩니다.

헤드리스 실행도 같습니다: `muse exec --json "lit plan a tiny todo app" < /dev/null`.

## 들어 있는 것

세션을 돌리고 모델을 고르는 것은 여전히 Muse이고, LitMuse는 그 둘레에 일하는 방식을 더해 직접 읽을 수 있는 평범한 파일로 남깁니다. 실제 프로젝트에서 Muse Code를 쓰면서, 끝났다는 말보다 먼저 확인한 증거와 지난번에 멈춘 자리에서 이어지는 세션을 원하는 사람에게 맞습니다. 테스트를 곁들인 기능, 리팩터, 조사 질문처럼 한 번에 끝나지 않는 일에서 가장 쓸모가 있고, 굳은 한국어와 영어 글도 다듬으며, [확장](#확장)을 더하면 발표 슬라이드와 Word 보고서도 만듭니다.

| 호스트 | lit이 더하는 것 |
| --- | --- |
| 한 줄을 받고 바로 일을 시작합니다 | 목표를 고정하고 실패하는 테스트를 먼저 씁니다 |
| 긴 세션에서 컨텍스트가 찹니다 | 컴팩션 전에 인계를 쓰고 뒤에 다시 읽습니다 |
| 다음 세션은 빈자리에서 시작합니다 | `lit now`가 최근 세션을 읽고 다음 일 하나를 가리킵니다 |
| 모델이 끝났다고 하면 끝납니다 | 계획에 맞춰 테스트와 실제 확인으로 검증합니다 |

**스킬 33개**는 필요할 때 불러오는 밀도 높은 Muse 스킬이며, 각 스킬에 필요한 참고 문서와 스크립트가 그 스킬 폴더 안에 함께 들어 있습니다. 카탈로그에는 짧은 설명만 올라가므로 개인 스킬이 많은 환경에서도 자리를 지킵니다. 여기에 LitFamily 확장이 된 스킬의 짧은 스텁 열 개가 더해집니다([확장](#확장) 참고).

| 분야 | 스킬 | 역할 |
| --- | --- | --- |
| 작업 고리 | lit-loop, litgoal, litwork | 목표 고정, 실패하는 테스트 먼저, 기록 남기기 |
| 계획과 구현 | lit-plan, start-work, lit-code, debugging, refactor, lit-commit, lsp, lsp-setup | 계획서 작성, 행별 구현 |
| 아이디어 다지기 | lit-brainstorm, ultra-brainstorm, deep-interview, lit-crucible | 넓히기, 아주 넓히기, 묻기, 압박 테스트 |
| 검토와 정리 | review-work, comment-checker, lit-burnoff, lit-burnoff-file | 다시 보기, 잔재 지우기 |
| 조사 | litresearch, autoresearch, autoconference, wikify, lit-comprehend | 병렬 탐색, 근거 추적 |
| 팀 | lit-team | 이 세션이 나누고, 맡기고, 합치고, 확인 |
| 글 | lit-humanizer | 한국어와 영어 다듬기, 사실 유지 |
| 이어 가기 | lit-adhd, lit-handoff, lit-init, rules | 인계, 지금 상황, 길잡이 |
| 도구 | structural-search, browser-drive, lit-hijack | 코드 모양 검색, 살아 있는 페이지, 공개된 노하우를 내 스킬로 옮기기 |

스킬들은 내 컴퓨터에 이미 있는 프로그램을 씁니다: autoresearch에는 Python 3.10~3.14(더 새로운 `python3`는 건너뛰고 이 범위에서 가장 새로운 `python3.X`를 씀), browser-drive에는 Chrome 또는 Chromium, 그리고 ast-grep과 `lsp` 스킬이 부르는 언어 검사 도구. 빠진 것과 설치 명령은 `doctor`가 알려 주며, LitMuse가 전역으로 무언가를 설치하는 일은 없습니다.

| 구성 | 내용 |
| --- | --- |
| **명령 6개** | `/lit <경로> <작업>`, `/lit-now`, `/lit-korean <파일 또는 글>`, `/lit-status`, `/lit-hud`, `/review-plan <계획 파일>` |
| **훅 10개** | 경로 선택, 계획 제한, 기록, 인계, 실시간 카드([훅별 설명](#훅)) |
| **에이전트 11개** | `litmuse/<이름>`으로 띄움(아래 목록) |
| **모델** | `npx @litfamily/litmuse models`가 Muse 자체 카탈로그에서 읽음 |

에이전트는 lit-planner, lit-executor, lit-verifier, qa-runner, quality-reviewer, librarian-researcher, 그리고 한국어 글 에이전트 다섯이며, 리뷰어와 한국어 에이전트는 읽기와 검색 도구만 씁니다. `models`는 내 Muse가 제공하는 모델과 추론 단계를 보여 주므로, Meta가 나중에 추가하는 모델도 LitMuse 업데이트 없이 그대로 나타납니다.

## 설치가 하는 일

`npx @litfamily/litmuse@latest install`은 LitMuse를 user 범위로 설치하므로 모든 프로젝트에서 쓸 수 있습니다. `npm install -g @litfamily/litmuse`는 그 설치 줄만 출력하고 플러그인을 넣거나 Muse 설정을 쓰지 않습니다. Muse에는 플러그인 마켓이 없어서 이 설치기가 유일한 경로이고, 훅이 마켓 사본과 함께 두 번 실리지 않습니다. 아래 그림은 설치 한 번을 왼쪽부터 따라갑니다. 윗줄은 설치기가 하는 일이고, 그 밑은 단계마다 파일을 쓰는 곳입니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/diagrams/install-approve.ko.dark.png">
    <img src="./assets/diagrams/install-approve.ko.light.png" width="900" alt="설치 네 단계와 단계마다 쓰는 곳. 1 미리 보기: npx로 실행하는 litmuse install이 쓸 곳을 모두 먼저 보여 주고, --dry-run이면 여기서 끝난다. 2 준비: Muse의 settings.json과 installed.json을 백업하고 번들을 ~/.local/share/litmuse/(bundle/, backups/, receipt.json)로 복사한다. 3 Muse에 설치: muse plugins validate와 muse plugins install --scope user를 실행하고 ~/.local/share/muse/plugins/installed.json에 기록되며, 스킬과 명령은 이때부터 동작한다. 4 승인: 훅 10개와 에이전트 11개를 한 번에 승인할지 묻고, 예라면 승인 상태가 ~/.config/muse/settings.json에 남고 아니요라면 muse plugins approve 줄을 출력한다. 아래 줄: 훅 명령마다 코드의 다이제스트를 담아 훅 코드가 바뀌면 다시 묻고, 에이전트 승인은 업데이트마다 다시 걸리며, 다이제스트와 다른 코드는 훅이 거부한다. 설치는 ~/.claude, ~/.codex, ~/.config/muse/skills/<id>/를 건드리지 않고 Muse 자격 증명 파일은 읽지도 않는다. ~/.config/muse/AGENTS.md에는 한 번 물어본 뒤 표시한 블록 안쪽만 쓰고, config agentFile off로 끈다.">
  </picture>
</p>

1. **미리 보기**는 쓸 위치를 모두 보여 주고 아무것도 쓰지 않습니다. `--dry-run`이면 여기서 끝납니다.
2. **준비**는 바꿀 Muse 파일을 백업하고, 플러그인을 LitMuse 폴더인 `~/.local/share/litmuse/bundle`에 복사합니다.
3. **Muse에 설치**는 `muse plugins install`을 user 범위로 실행하고, `muse` CLI가 Muse 플러그인 저장소에 플러그인을 기록합니다. 스킬과 명령은 이때부터 바로 동작합니다.
4. **승인**은 `lit`이라는 말이 켜지는 단계로, Muse가 사용자 승인 뒤에만 실행하는 21개(훅 10, 에이전트 11)를 다룹니다. 설치기는 모두 승인할지 묻고(Enter는 아니요입니다), 예라고 답하면 그 답이 Muse 설정에 남습니다. 아니라고 답하거나 `--yes`로 실행하면 나중에 실행할 `muse plugins approve ...` 줄을 출력합니다.

그림의 맨 아래 줄은 업데이트 뒤에 다시 묻는 이유, 설치가 손대지 않는 곳, 동의를 받은 뒤에만 쓰는 파일 하나([규칙 파일 블록](#muse-자체-규칙-파일의-짧은-블록))를 정리했습니다. Muse는 플러그인이 업데이트될 때마다 에이전트 승인을, 훅 코드가 바뀐 때마다 그 훅의 승인을 다시 요구하므로, 업데이트 뒤에는 설치기가 그 부분만 한 번 더 묻고, 승인할 때까지 Muse는 기다리는 훅을 실행하지 않습니다. `doctor`에서는 아직 승인을 기다리는 항목이 `APPROVAL NEEDED`와 실행할 명령으로 표시됩니다.

터미널에서 처음 설치하면 질문을 최대 네 개 합니다. 승인(기본 아니요), [규칙 파일 블록](#muse-자체-규칙-파일의-짧은-블록)(기본 예), [자동 핸드오프 퍼센트](#자동-핸드오프)(다이얼, Enter는 지금 설정 유지, 처음에는 끔), [확장](#확장)(기본 아니요)입니다. 이미 정해진 질문은 건너뜁니다.

`install`, `update`, `doctor`, `--help`는 맨 위에 신스웨이브 LIT 마크를 찍어서, 어느 도구가 말하는지 한눈에 보이게 합니다. 마크는 출력되는 터미널에 맞춰 그려집니다. truecolor나 256색 터미널에서는 컬러로, 색이 꺼져 있으면(`NO_COLOR`, `TERM=dumb`, 8색 터미널) 같은 그림이 색 없이 나옵니다. 출력이 파이프나 로그, 모델의 bash 도구로 가거나 창 폭이 24칸보다 좁으면 `LIT · muse code` 한 줄만 나옵니다. `doctor --json`에는 마크가 없습니다.

40칸 12줄 이상인 터미널 창에서는 설치 계획, 질문, 진행 상황, 마지막 요약이 카드로 나옵니다. 질문 카드는 몇 번째 질문인지(`LIT 1/4`) 알려 주고, 예라고 하면 무엇을 하고 아니요라고 하면 무엇을 그대로 두는지 한 문장으로 말하며, 기본값을 표시합니다. `y`나 `n`을 누르면 바로 답이 되고, 화살표 키나 `Tab`으로 옮긴 뒤 Enter를 눌러도 됩니다. 승인 질문에서 `l`을 누르면 답하기 전에 훅과 에이전트를 모두 볼 수 있습니다. Esc는 아무 답도 하지 않고, Ctrl+C는 설치를 멈춥니다. `NO_COLOR`를 설정하면 색 없는 카드가, UTF-8이 아닌 로캘에서는 ASCII 카드가 나옵니다. `--yes`, `--dry-run`, `TERM=dumb`, `LITMUSE_AGENT_FILE`을 쓰거나 파이프, CI에서 실행하면 같은 내용이 일반 텍스트로 나옵니다.

마지막 패널은 무엇을 어디에 썼는지 알려 줍니다. 아래 그림은 실제 Muse 세션이 아니라 Muse를 흉내 내는 시험용 대역으로 찍었습니다.

<p align="center"><img src="./assets/showcase/install-done.webp" width="820" alt="설치의 마지막 패널. 답한 단계 다섯(install steps, approvals, approved, rules file, extensions는 not now) 아래에 LitMuse 1.1.4 is installed 패널이 있고, Muse 플러그인, 번들, 플러그인 목록, Muse의 사본, Muse 설정, 영수증, 규칙 파일, 승인과 다음 세 단계 restart, start, check가 적혀 있습니다." /></p>

Muse 안에서 `/skills`는 LitMuse 스킬을, `/plugins`는 플러그인을 보여 줍니다.

### 설치 질문

설치기는 어디에 무엇을 쓸지 먼저 모두 보여 주고, 아래 순서로 짧은 질문을 최대 네 개 합니다.

| 질문 | Enter를 누르면 | 무엇을 묻나 |
| --- | --- | --- |
| Approvals (실행 허용) | 아니요 | LitMuse의 훅 10개와 에이전트 11개를 Muse가 실행해도 되는지 |
| Rules file | 예 | Muse 규칙 파일에 짧은 LitFamily 구역을 넣을지 |
| Auto handoff | 지금 설정 유지 (처음에는 꺼져 있고, 40%가 무난합니다) | 컨텍스트가 몇 퍼센트 찼을 때 인계 메모를 쓸지, 끔부터 99%까지 |
| Extensions | 아니요 | 발표자료, 문서, 엑셀, 그림, 웹 화면, 영상, 3D 장면을 만드는 스킬 17개를 지금 설치할지 |

Approvals에서 아니요를 고르면 스킬과 명령은 쓸 수 있어도 `lit`으로 시작하는 요청, 위험한 명령을 막는 장치와 복원 지점, 인계 메모는 켜지지 않습니다.
모두 훅이 하는 일이기 때문입니다. 마음이 바뀌면 설치 명령을 다시 실행해 `y`를 누르거나, 설치기가 출력한 `muse plugins approve …` 줄을 실행하세요.
그다음 Muse를 종료했다가 다시 시작합니다.

### 설치 옵션

- **`--dry-run`**: 미리 보기만 하고 아무것도 쓰지 않습니다.
- **`--yes`**: 에이전트나 CI 셸에서 질문 없이 설치합니다. 터미널이 없는 셸은 이 옵션이 없으면 미리 보기만 합니다. 규칙 파일 블록은 들어가고(`--no-agent-file`이면 그 실행에서만 빠지고, `config agentFile off`면 계속 빠짐), 승인은 사용자 몫으로 남아 명령만 출력됩니다.
- **`--approve`**: 질문 없이 승인까지 진행하는 스크립트용입니다.
- **`--scope project`**: 한 프로젝트에만 설치합니다.
- 둥근 끝이 들어 있는 아이콘 글꼴은 아이콘 글꼴이 없을 때 `install`과 `update`가 함께 추가합니다. 옵션도 질문도 없습니다([둥근 끝](#둥근-끝)). `--round`나 `--glyphs auto`가 든 예전 명령도 그대로 동작하며 더 이상 아무 말도 하지 않습니다.
- **`--auto-handoff <1-99|off>`**: 컨텍스트가 몇 퍼센트 찼을 때 인계 메모를 쓸지 모든 프로젝트에 대해 정하고, 다이얼은 건너뜁니다. 그 밖의 값(`0`, `100`, 낱말)은 아무것도 쓰기 전에 종료 코드 2로 끝납니다. 이 옵션 없는 `install --yes`는 설정을 바꾸지 않습니다.
- **`--agent`**: 코딩 에이전트용 설치 안내만 출력하고 끝납니다.

설치기가 모르는 옵션이 있으면 아무것도 쓰지 않고 종료 코드 2로 끝납니다.

## 더 많은 화면

이 문서에서 카드, 훅, 보고서를 보여 주는 그림은 모두 임시 프로젝트에서 LitMuse 코드가 실제로 낸 출력이고, 실제 Muse 세션은 쓰지 않았습니다. Muse는 훅 글을 사용자에게 그리지 않으므로, 훅 그림은 각 훅이 모델에게 건네는 내용을 보여 줍니다. 모델은 그것을 옮겨 줍니다.

**카드 두 장 더.**

<table>
<tr><td width="50%" valign="top"><img src="./assets/showcase/card-loop.webp" width="400" alt="lit-loop의 카드. 단계 지도에서 PIN과 RED는 체크되고 GREEN이 켜져 있으며, task 1/4, 다음 줄 2. Keep commas inside quoted fields, 마지막 도구 write_file, lit-loop 스킬 알약이 보입니다." /><br /><b>lit-loop</b> · 실패하는 테스트를 두고 고치는 중</td><td width="50%" valign="top"><img src="./assets/showcase/card-done.webp" width="400" alt="실행이 끝났을 때의 카드. 윗줄에 DONE, 모든 단계 체크, task 4/4, 두 레인 모두 done입니다." /><br /><b>start-work</b> · 모든 행 체크</td></tr>
</table>

**`lit` 프롬프트 하나에 더해지는 것.** 프롬프트 훅이 모델에게 경로, 첫 줄로 찍을 글, 기록을 두는 곳을 알려 줍니다. 그림에서는 긴 경로를 줄였습니다.

<p align="center"><img src="./assets/showcase/activation-loop.webp" width="820" alt="lit loop make the CSV parser keep commas inside quoted fields 프롬프트에 대해 프롬프트 훅이 모델에게 건네는 내용: LIT IGNITED 줄, 다른 스킬을 불러오지 말고 직접 하라는 작은 작업 지시, 세션 원장 경로, 그리고 목표는 프로젝트에 이미 있는 검사로 RED 테스트 뒤에만 세울 수 있다는 안내." /></p>

**묻는 실행의 목록.** `npx @litfamily/litmuse@latest config autonomy ask`로 얻는 실행입니다. 스스로 할 수 없는 단계를 보관해 두고, 할 수 있는 일을 다 하면 목록 하나와 그것을 매듭짓는 몇 마디를 보여 줍니다.

<p align="center"><img src="./assets/showcase/inbox.webp" width="820" alt="Stop 훅이 내는 실행 끝 목록: WAITING-ON-USER, 기다리는 행 하나, 최신 것부터 보류한 단계 넷(git push origin main --tags, npm publish --access public, git tag v0.3.1, npm version patch), 그리고 답 lit approve x, lit deny, lit clear, lit skip-row, lit pause." /></p>

**남은 것이 없는 실행**은 한 문장으로 닫힙니다.

<p align="center"><img src="./assets/showcase/done.webp" width="820" alt="모든 행이 체크되고 node ok.mjs가 통과한 뒤의 Stop 훅: plans/2026-11-30-quoted-commas.md가 완료되었습니다." /></p>

**지금 어디쯤이고, 나는 뭘 하면 되나.** `lit now`라고 칩니다(`lit adhd`, `lit 지금`, `lit 현황`, `lit 어디까지`, `/lit-now`도 똑같습니다). 이미 일을 한 세션에서는 그 세션 이야기만 길어야 스물다섯 줄쯤으로 답합니다. 어디까지 왔는지, 단계별로 어떤지, 지금 무슨 일이 돌고 있는지, 내가 할 일은 무엇인지, 그리고 재 본 적이 있을 때만 얼마나 남았는지입니다. 새 세션에서는 최근 세션 전체를 카드 한 장으로 보여 줍니다. `lit now 자세히`는 어느 세션에서든 모든 세션의 보드를 열고, `--here`, `--since 3d`, `--max 5`를 붙이면 이 폴더만, 더 짧은 기간만, 더 적은 세션만 카드로 봅니다. 언어나 모양도 붙일 수 있습니다(`lit now 알기 쉽게`). 할 일을 붙이면(`lit now 로그인 화면 추가해줘`) 평소의 `lit` 요청입니다.

`lit` 없이 그냥 물어봐도 됩니다. `현재 상황은?`, `내가 뭐하면 돼?`, `ETA?`처럼 메시지 전체가 이런 질문일 때만 통하고, 이때는 LIT 줄이 나오지 않습니다. 어느 쪽이든 보기만 합니다. 돌던 일은 같은 턴에서 이어지고, `yes`를 기다리던 승인은 그대로 기다립니다. Muse는 훅이 쓴 글을 화면에 보여 주지 않으므로 답은 모델이 쓰고, 훅은 무엇을 보고 답할지 알려 줍니다. 새 세션인지는 Muse가 남기는 세션 기록으로 가리고, 그 기록을 읽을 수 없으면 이 세션 이야기로 답합니다.

경로나 파일 이름(`lit continue HANDOFF.md`, `lit review.md`) 속의 낱말은 루트를 고르지 않고, 따로 떨어진 낱말만 고릅니다. 점은 바로 뒤에 영문 글자, 숫자, `_`, `-`가 올 때만 이름을 잇습니다. 마침표나 말줄임표(`lit review.`, `lit... fix this`, `lit review.고쳐줘`)는 문장부호이고, 하이픈으로 이은 낱말(`code-review`)은 전과 같이 한 낱말입니다. 없는 계획을 이름으로 든 시작은 아무것도 시작하지 않고 지금 돌던 실행을 그대로 둡니다. 같은 세션에서 다른 계획을 시작하면 실행이 바뀌고, 앞 실행이 끝난 것인지 바뀐 것인지(확인 실패, 남은 행, 읽을 수 없는 계획이면 바뀐 것) 알려 주며 `Done when` 확인은 돌리지 않습니다.

이 카드를 만드는 수집기 `litmuse rewind`는 Muse 세션과 계획, Git을 읽고 여섯 줄쯤으로 답합니다. 마지막으로 본 뒤 무엇이 바뀌었는지, 지금
할 일 하나, 그대로 입력할 말입니다. Muse가 답하는 언어로 나오고, `--en`을 붙이면 영어입니다. 터미널에서 `litmuse rewind`만 치면 한국어이고 `--lang en`이면 영어입니다.
Muse가 긴 세션을 압축하기 전에 PreCompact 훅이 짧은 메모를 남기고, 다음 SessionStart가 그것을 돌려줍니다. 할 일은 정해진 규칙표가 증명할 수 있는 기록(체크된 계획 행, 끝난 실행, 커밋)만 보고 고릅니다.
그래서 끝났다고 말만 한 세션은 끝난 것으로 치지 않고, push는 언제나 내가 답할 질문으로 남습니다. `lit now 자세히`라고 하면 막대와
마일스톤, 잊지 말 것이 담긴 KPI 보드와 세션별 브리프가 열립니다.

<p align="center"><img src="./assets/showcase/adhd-verdict-ko.webp" width="820" alt="litmuse rewind: 마지막 확인 이후 1개 끝남, 1개가 너를 기다림. 지금 할 일: payments-api에서 그 세션의 질문에 답하기. 입력: 없음 — payments-api에서 직접 답하기. 이유: 그 세션이 네 답을 기다림, 안 하면 계속 기다림. 읽음 2/2 세션." /></p>

자세히 보기입니다.

<p align="center"><img src="./assets/showcase/adhd-brief.webp" width="820" alt="litmuse rewind --detail: At a glance 보드, Ended 표가 있는 세션 브리프, 2/3에 있는 release-v2 계획의 로드맵 게이지, 박스로 둘러싼 권장 다음 단계." /></p>

Muse가 세션을 압축하기 전에 PreCompact 훅이 남기는 기록입니다.

<p align="center"><img src="./assets/showcase/handoff.webp" width="820" alt="cat .litmuse/handoff/latest.md: start-work 경로, 3개 체크와 1개 열린 계획, 다음 열린 행, 최근 원장 줄이 담긴 LitMuse 압축 스냅샷." /></p>

## 상태 카드

Muse의 `/hud`는 켜고 끄는 고정 항목 목록이라서 플러그인 글은 올릴 수 없습니다. 그래서 LitMuse는 경로, 계획 진행, 지금 돌고 있는 자식 에이전트를 담은 자체 실시간 기록을 두고, `/lit-status`와 `litmuse status --card`로 보여 줍니다. 카드 주변 터미널 모양의 추천 `/hud`와 테마 프리셋은 [hud-preset.md](./hud-preset.md)에 있습니다.

어두운 터미널이 64칸 이상이고 256색 또는 truecolor이면 카드에 테두리가 생깁니다(256색에서는 같은 카드를 가장 가까운 팔레트 색으로 그립니다). 기본 프로필이 밝고 256색뿐인 macOS Terminal.app에서는 `COLORFGBG`가 어두운 배경이라고 알리거나 `LITMUSE_CARD=framed`를 주지 않는 한 글로만 된 카드가 나오고, `LITMUSE_CARD=plain`은 어디서나 테두리를 끕니다. `litmuse status`는 `card:` 한 줄로 어떤 카드가 왜 나오는지 알려 줍니다. 위쪽 테두리 왼쪽에는 설치된 버전이 적힌 `LIT` 알약(`🔥 LIT v1.1.24`, 좁은 카드에서는 버전을 뺍니다)과 워크플로 이름, 오른쪽에는 상태(`RED ●`, `YOUR TURN ●`, `DONE ✓`, `idle`)가 있습니다. 그 아래로 단계가 이어지고 지금 단계는 알약으로 보이며, 다음 줄에 계획이나 목표의 게이지와 다음 행, 방금 끝난 도구가 나옵니다. 계획에 `BLOCKED:`나 `IMPOSSIBLE:`로 표시된 행이 남아 있으면 그 수가 계획의 개수 옆에 붙고(`3/22 · 18 blocked`), 자리가 모자라면 이것부터 빠집니다. 아직 돌고 있는 셸 명령은 시간과 함께 따로 한 줄을 받고(안에 든 비밀 값은 가립니다), 실행이 내 답을 기다리면 `‖ waiting on you`가 뜹니다. 스레드와 자식 에이전트는 한 줄씩 게이지나 시간을 달고, 그 밑에 쓰기로 한 스킬이 있습니다. 아래쪽 테두리에는 1퍼센트마다 움직이는 게이지로 컨텍스트가 찬 정도, git 브랜치, 계획 파일, 실행 시간이 적힙니다. 기록이 없는 항목은 나오지 않습니다. 다른 터미널에서는 글로만 된 카드가 나옵니다. 워크플로와 실행 시간, 체크한 행과 전체 행과 다음 행, 레인을 적습니다.

쉴 때 카드는 어두워지고 `READY`를 보여 주며, 계획이 있으면 다음에 할 행도 함께 보여 줍니다.

<p align="center"><img src="./assets/card/idle.webp" width="960" alt="실행 중인 경로가 없을 때의 litmuse status --card 테두리 카드. 어두운 색으로 LIT, ready, READY, 빈 게이지가 달린 task 0/4, 다음 행 1. Write the failing test, 아래 테두리의 main 브랜치와 계획 파일, 어두운 반쯤 잠긴 해가 보입니다." /></p>

계획이 돌 때 카드는 경로와 계획 파일, 다음 행을 보여 줍니다.

<p align="center"><img src="./assets/card/working.webp" width="960" alt="lit-plan이 실행 중일 때의 litmuse status --card 테두리 카드. 위 테두리에 PLAN, 단계 줄에는 plan이 알약으로 있고, 빈 게이지가 달린 task 0/4, 다음 행 1. Write the failing test, 실행 중인 lit-plan 스레드, lit-plan 스킬 칩, 밝은 노을이 보입니다." /></p>

행에 체크하면 개수와 다음 행 표시가 바뀝니다.

<p align="center"><img src="./assets/card/after.webp" width="960" alt="이어진 start-work 실행에서 1번 행을 체크한 뒤의 카드. 단계 지도에 work가 켜져 있고, task 1/4 게이지가 4분의 1 찼으며 다음 행은 2. Keep commas inside quoted fields입니다." /></p>

터미널에서 `litmuse status --card`를 실행하면 카드 위에 마크도 붙습니다. 테두리 카드에서는 반쯤 잠긴 해와 그 위의 별, 해에서 퍼지는 바다가 글이 없는 칸을 채우고, 자리가 없으면 카드가 한두 줄 늘어납니다. 해는 활성 경로가 없으면 어둡고, 카드가 사용자를 기다리면 호박색, `lit now` 카드가 떠 있을 때는 무지개색입니다. 터미널이나 설치된 아이콘 글꼴이 둥근 끝을 그릴 수 있으면 알약과 게이지가 모두 둥글고, 아니면 모두 네모입니다. 고르는 방법은 [둥근 끝](#둥근-끝)에 있습니다. `/lit-status`가 모델의 bash 도구로 카드를 돌릴 때나 색이 꺼져 있을 때는 원래의 `LIT ·` 머리줄이 그대로 남고, `--json`은 기록만 출력합니다.

카드를 작업 옆에 계속 띄워 두려면 `--watch`를 붙입니다. 카드가 터미널을 차지하고, Muse 세션이 일하는 동안 바다가 흐르고 별이 반짝이고 해와 알약 위로 빛이 지나갑니다. 세션이 멈추거나 15분 동안 아무 일이 없으면 그림은 멈추고 글과 시간만 갱신됩니다. `q`나 Ctrl+C를 누르면 터미널이 원래대로 돌아옵니다.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/card/watch-still.webp" /><img src="./assets/card/watch.webp" width="960" alt="lit-executor 레인 하나와 start-work가 실행 중일 때 움직이는 litmuse status --card --watch 테두리 카드. 분홍에서 보라, 하늘색으로 이어지는 네온 테두리 안에서 work 알약과 스킬 알약 위로 빛이 지나가고, 반쯤 잠긴 해에서 바다가 흐르며 별이 반짝입니다." /></picture></p>

Muse는 자기 화면 안에 플러그인 글을 그리지 않으므로, 이 카드는 다른 창이나 분할 창에 연 셸에서 실행합니다. `LITMUSE_MOTION=off`면 장면은 그대로 두고 움직임만 멈춥니다. `NO_COLOR`, 색이 적은 터미널, 밝은 배경, 64칸 미만에서는 계속 갱신되는 일반 카드를 보여 줍니다.

카드는 실행이 무엇을 기다리는지와 한 턴에 얼마나 들었는지도 알려 줍니다. 위쪽에는 모델과 추론 강도, 창 크기, 마지막 프롬프트가 한 줄로 잘려 나옵니다. 아래쪽 테두리에는 `turn +<tokens> · cache <n>%`가 더해지고(공급자가 캐시 정보를 주지 않으면 캐시 비율은 빠집니다), 자동 핸드오프가 켜져 있는 동안은 `handoff@60%`도 나옵니다. 보관된 단계가 있는 실행은 `<n> parked`를 보여 줍니다. 열린 줄이 모두 막혀 있으면 보관된 단계가 내 승인으로 실행될 수 있는 동안 `paused · approval needed`를, 내가 없이는 아무것도 못 하면 `paused · waiting on you`와 `YOUR TURN`이 적힌 윗줄을 보여 줍니다. 10분 동안 조용한 도우미는 호박색으로 바뀌며 `quiet for 12m`과 `wake it?`가 붙습니다. `litmuse invite @id` 뒤에는 `★ club`이 달린 금색 클럽 모양이 됩니다. Muse는 5시간 한도와 주간 한도를 어떤 파일에도 남기지 않으므로 카드에 그 둘은 없습니다.

설정은 재시작 없이 카드를 바꿉니다. `config look`, `motion`, `accent`, `appearance`, `band`는 모양과 작업 사이에 카드를 보일지를 정하고, `config notify finish`는 LIT 작업이 끝나거나 3분 이상 걸린 턴이 끝날 때 터미널 알림을 한 번 보내며, `config parkPing`은 보관된 단계마다 한 번 보냅니다. `litmuse evidence`는 카드 뒤의 목표 기준, 도우미 레인, 게이트 결과를 세 구역의 평범한 글로 출력합니다.

### 둥근 끝

둥근 끝은 아이콘 글꼴 글자 두 개라서, 직접 그려 주는 터미널이나 그 글자가 있는 글꼴이 필요합니다. `install`과 `update`는 아이콘 글꼴이 없을 때 기호 전용 Nerd Font(`SymbolsNerdFontMono-Regular.ttf`와 라이선스)를 사용자 글꼴 폴더에 추가합니다. macOS는 `~/Library/Fonts`, Linux는 `${XDG_DATA_HOME:-~/.local/share}/fonts`입니다. 묻지 않으며, Windows에서는 추가하지 않습니다(Windows Terminal과 VS Code가 끝을 직접 그립니다). 내려받기가 실패하면 `ICON_FONT:` 한 줄만 출력하고 설치는 끝까지 갑니다. 글꼴이 여전히 없으면 세션을 시작할 때 백그라운드에서 하루에 한 번까지 다시 시도하고, 세션이 기다리게 하지 않습니다. 글꼴이 설치됐다고 터미널이 그 글꼴을 쓰는 것은 아닙니다. 터미널 글꼴을 전체 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를 대체 글꼴로 추가하세요(iTerm2는 Non-ASCII Font, VS Code는 `terminal.integrated.fontFamily`, kitty는 `symbol_map`). Terminal.app에는 대체 글꼴 설정이 없어 글꼴 자체를 전체 Nerd Font로 바꿔야 합니다.

끝을 그릴 수 없는 곳에서는 게이지가 끝 모양 없이 같은 칸으로 그려지며, 네모 상자는 그리지 않습니다. 진행 게이지는 대괄호 없이 `▉▉▉░░ 3/5`로 읽힙니다.

`install`, `update`, `doctor`는 `ROUND_ENDS:` 한 줄로 끝납니다. `ready`는 터미널이 직접 그리는 상태, `check`는 아이콘 글꼴이 있어서 눈으로 확인할 차례인 상태이고, `square`에는 이유와 해결 방법 하나가 붙습니다.

카드는 프로젝트 밖에 있는 `~/.local/state/litmuse/` 아래 훅 기록을 읽습니다. 다른 세션을 어떻게 보여 주는지는 [카드 뒤의 실시간 기록](#카드-뒤의-실시간-기록)에 있습니다.

## 자동 핸드오프

긴 세션은 모델 컨텍스트를 채우고, Muse가 컴팩션하면 요약에서 세부 사항이 떨어져 나갑니다. 그래서 컴팩션 전에 PreCompact 훅이 인계 파일을 쓰고, 컴팩션 뒤에 SessionStart가 새 파일을 대화로 다시 읽어들입니다. 멈추기 전에 `lit handoff`, 돌아오면 `lit now`를 쓰면 되고, 패킷에는 만든 것, 확인한 방법, 남은 일이 들어갑니다.

Muse가 스스로 컴팩션하기 전에 메모를 받으려면 `lit-handoff auto on 60`을 입력합니다(1에서 99 사이의 아무 퍼센트, `off`와 `status`도 됩니다). 그러면 LitMuse가 Muse의 세션 로그에서 Muse 자신이 추정한 컨텍스트 사용량을 읽고, 세션이 처음 그 퍼센트에 닿을 때 인계 메모를 저장한 뒤 메모를 한 번 요청합니다. Muse에서는 어떤 훅도 컴팩션을 시작할 수 없어서, 메모 끝에 `/compact`를 입력하라는 안내가 붙습니다. 세션이 쉬는 동안 컴팩션되면 다음 메시지를 입력할 때 이어 가며, `litmuse doctor`에도 그렇게 나옵니다. 셸에서는 `litmuse config autoHandoff 60`이 같은 일을 합니다.

설치기는 모든 프로젝트에 적용할 퍼센트를 다이얼로 한 번 묻습니다. ←/→는 5칸, ↑/↓는 1칸 움직이고, 숫자를 치면 그 값이 되고, `o`는 끄고, Enter는 카드에 보이는 값을 유지합니다. 지금 적용 중인 값에서 시작하며(처음에는 끔, 40이 무난한 시작값), 답은 LitMuse의 `config.json`에 `autoHandoffDefault`로 저장됩니다. 프로젝트에서 직접 친 `lit-handoff auto on <퍼센트>`가 이 기본값보다 우선하고, 직접 친 `lit-handoff auto off`도 하나의 선택으로 남아 기본값보다 우선합니다. `lit-handoff auto status`, `litmuse doctor`, 카드, Stop 훅이 같은 값을 읽고, `status`와 `doctor`는 값이 어디서 왔는지 알려 줍니다. 나중에 바꾸려면 `litmuse config autoHandoffDefault <퍼센트|off>`, `install --auto-handoff <퍼센트|off>`, 또는 설치를 다시 실행하세요. 이 기본값은 `config.json`의 다른 설정과 같아서 제거해도 그대로 남습니다.

훅은 기록 한 줄로 답합니다.

<p align="center"><img src="./assets/handoff/saved.webp" width="960" alt="muse plugins hook test로 PreCompact 훅을 실행한 터미널 카드. 상태 completed, 종료 코드 0, 시스템 메시지 LitMuse saved .litmuse/handoff/latest.md." /></p>

스냅샷에는 실행 계기, 세션, 경로, 열린 행이 있는 계획, 최근 기록 줄이 들어갑니다.

<p align="center"><img src="./assets/handoff/latest.webp" width="960" alt="cat .litmuse/handoff/latest.md 터미널 카드. LitMuse 압축 스냅샷으로 trigger auto, start-work 경로, 3개 체크와 1개 열린 행의 계획, 다음 열린 행, edit_file과 bash의 최근 기록 세 줄을 보여 줍니다." /></p>

## 확장

LitMuse의 핵심은 그 자체로 완성되어 있고 혼자서도 돌아갑니다. 계획, 구현, 검토, 조사, 인계를 비롯해 스킬 표에 있는 일에는 다른 것이 필요 없습니다. 파일과 3D 장면을 만드는 스킬 17개(덱, 문서, 시트, 그림, 디자인, 영상 커버, 3D 장면. 3D 렌더링에는 Blender가 필요하며 설치하지 않습니다)는 확장 선반인 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 있는 LitFamily 확장이며, 쓰는 것을 LitMuse 옆에 함께 설치하면 LitFamily를 온전히 누릴 수 있습니다. 터미널에서 `install`과 `update`는 끝에 y/N 한 번으로 아직 설치하지 않은 것을 설치할지 묻고(처음 열 개를 이미 갖고 아니요라고 한 적 없는 사람에게는 나머지 일곱 개만 묻고)(아니요는 기억하므로 다음 업데이트에서는 묻지 않습니다), 터미널이 없으면 한 줄만 보여 주며, 그런 실행 뒤 첫 Muse 세션에서 한 번 더 알려 줍니다.

처음 열 개는 스텁마다 id와 `lit` 경로, 카탈로그 항목은 그대로이고, 스텁은 설치한 사본으로 넘기거나, y/N 질문을 한 번 하고 예라는 답을 받으면 설치합니다. 대신 만든 결과물을 내놓는 일은 없습니다.

| 묶음 | 스킬 |
| --- | --- |
| `decks` | lit-pptx |
| `documents` | lit-docx |
| `sheets` | lit-xlsx |
| `figures` | lit-diagram-drawer, lit-schematic, lit-scientific-visualization |
| `design` | frontend-ui-ux, visual-qa |
| `video-covers` | lit-typographic-motion, readme-studio |
| `3dscenes` | 3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant (스텁도 `lit` 경로도 없음, `extensions install --family 3dscenes`로 설치) |

**직접 설치하기.** 이럴 일은 드뭅니다. Muse가 물을 때 예라고 답하거나 아래의 `extensions install`을 쓰면 됩니다. 직접 하려면 선반을 한 번 클론한 뒤, 확장을 하나씩 Muse 사용자 스킬로 설치합니다. wjgoarxiv-skills가 스킬마다 따로 두는 Muse판을 설치하면 됩니다.

```bash
git clone https://github.com/wjgoarxiv/wjgoarxiv-skills
```

그다음 확장마다, 작업하는 프로젝트에서 `<skill>`을 그 id로 바꾸어 세 줄을 실행합니다.

- **첫 줄**은 읽기만 합니다. 그 id로 Muse가 불러올 수 있는 폴더를 모두 보여 줍니다(Muse 사용자 스킬, Muse가 함께 읽는 개인 폴더 `~/.claude/skills`와 `~/.codex/skills`, 프로젝트의 `.agents/skills`와 `.claude/skills`).
- **둘째 줄**은 Muse 사용자 스킬에 이미 있는 사본을, 직접 넣은 파일까지 폴더째, 그 옆 `extension-backups/` 아래 날짜 폴더로 옮깁니다. Muse는 그 폴더를 읽지 않고, 옮길 것이 없으면 아무것도 하지 않습니다.
- **셋째 줄**이 설치합니다.

```bash
command ls -d "${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/<skill>" "$HOME/.claude/skills/<skill>" "$HOME/.codex/skills/<skill>" .agents/skills/<skill> .claude/skills/<skill> 2>/dev/null
D="${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/<skill>"; B="${XDG_CONFIG_HOME:-$HOME/.config}/muse/extension-backups/$(date +%Y%m%d-%H%M%S)"; [ -e "$D" ] && mkdir -p "$B" && mv "$D" "$B/" && echo "moved to $B/<skill>"
muse skills install <path to your wjgoarxiv-skills clone>/variants/litmuse/<skill> --scope user
```

업데이트는 세 줄을 다시 실행하면 됩니다. 빼려면 둘째 줄을 실행한 뒤 `muse skills uninstall <skill>`을 씁니다. 그러면 Muse의 기록만 지웁니다. LitMuse 설치기와 업데이트, 제거 명령은 이 폴더를 쓰거나 지우지 않으므로, LitMuse를 올려도 설치한 사본은 그 자리에 그대로 있습니다.

<details>
<summary>Muse판이란 무엇이고, Muse가 사본의 순위를 어떻게 매기는지</summary>

- **혼자 돌아가는 판.** Muse판은 Muse에서 혼자 돌아가도록 다시 쓴 스킬입니다. 쓰는 도우미와 글꼴, 잠금 파일을 폴더 안에 함께 싣고 Muse 도구로 일합니다. 엔진이 필요하면(오피스 런타임, 다이어그램 렌더러, matplotlib, 모션 엔진) 처음 쓸 때 설치된 폴더에서 직접 준비하므로 LitMuse 훅이나 승인, 런타임 명령이 필요 없습니다.
- **같은 id.** 다음 세션부터 사본이 같은 id의 사용자 스킬로 보이고, `lit` 경로는 그 사본을 불러오며, `doctor`는 겹침 대신 `INFO moved`로 보고합니다.
- **사는 곳.** 사본은 `$CONFIG_DIR/skills/<skill>/`에 있고, LitMuse 설치기와 업데이트, 제거 명령은 이 폴더를 쓰거나 지우지 않습니다.
- **Muse의 잠금 파일.** Muse는 설치마다 자기 잠금 파일(`$CONFIG_DIR/skills/.muse/lock.json`: 원본 폴더, 시각, 파일 해시)에 기록하고, 이미 있는 폴더 위에는 설치하지 않습니다. 둘째 줄을 먼저 두는 까닭입니다.
- **순위.** `~/.claude/skills`나 `~/.codex/skills`의 개인 사본은 사용자 스킬보다 순위가 낮아 가려진 것으로 표시되고, 프로젝트의 `.agents/skills`나 `.claude/skills` 사본은 그 프로젝트 안에서 사용자 스킬보다 앞섭니다.
- **업데이트.** `--force`와 `muse skills update`는 쓰지 마세요. 둘 다 배포 파일만 제자리에서 다시 쓰고 다른 파일은 모두 남겨서, 새 판에서 빠진 파일이 그대로 남습니다.

</details>

**LitMuse에게 맡기기.** `npx @litfamily/litmuse extensions install <skill>`은 같은 단계를 실행하고, 영수증은 계속 Muse의 잠금 파일입니다. 무언가를 쓰는 명령은 모두 계획부터 보여 줍니다. 터미널에서는 그다음 `Install now? [y/N]`(update와 remove는 `Update now?`, `Remove now?`, Enter는 아니요)을 묻고, 예라고 답하면 두 번째 명령 없이 끝까지 진행합니다. `--yes`는 질문을 건너뜁니다. `--dry-run`, `--json`, CI, 터미널이 없는 실행은 묻지 않고 `--yes` 없이는 아무것도 바꾸지 않습니다. `install`이나 `update`에 붙인 제품 자체의 `--yes`는 확장 묶음 질문에 대한 답이 아니며, 그 질문은 터미널 앞의 사람이 받거나, `install --agent`를 읽은 코딩 에이전트가 사용자에게 합니다. 에이전트는 분명한 예를 받은 뒤에만 `npx --yes @litfamily/litmuse@latest extensions install --all --yes`를 실행합니다. Muse 세션에서 요청에 설치되지 않은 확장이 필요하면 스텁이 y/N 질문을 한 번 하고, 예라고 답하면 직접 설치한 뒤 이어서 진행합니다. 아니요는 그 세션에서 다시 묻지 않습니다.

<details>
<summary><code>extensions</code> 명령과 각각이 살피는 것</summary>

`install`은 먼저 살펴보고, Muse가 읽는 다른 폴더에 같은 이름의 스킬이 있으면 멈추고 그 경로를 알려 줍니다(그 폴더는 건드리지 않으며, `--allow-shadow`를 주면 경고만 하고 설치합니다). 이미 있는 폴더는 날짜가 붙은 `extension-backups/` 폴더로 옮긴 뒤 `muse skills install`을 부르고, id 여러 개나 `--family <name>`, `--all`도 받습니다. `--from <clone>`을 주면 직접 받은 클론을 쓰고, 주지 않으면 LitMuse가 `variants/litmuse`만 담은 얕은 클론을 `~/.cache/litmuse/extensions-src`에 두고 실행할 때마다 새로 받으며, git이나 네트워크가 없으면 아무것도 바꾸기 전에 멈추고 `--from`을 권합니다.

| 명령 | 하는 일 |
| --- | --- |
| `list` | 확장마다 설치 안 됨, 설치됨(원본, 시각), 직접 둔 폴더, 같은 이름의 사본 |
| `check` | 손볼 곳과 고치는 줄 |
| `update` | 선반에서 파일이 바뀐 확장만 다시 설치 |
| `remove` | 폴더를 백업으로 옮긴 다음 `muse skills uninstall` 실행 |
| `prune-backups` | `extension-backups/` 안의 날짜 폴더만 지움 |
| `prune-versions` | Muse는 확장마다 사본 하나만 둔다는 설명만 출력 |

```bash
npx @litfamily/litmuse extensions list
npx @litfamily/litmuse extensions check
npx @litfamily/litmuse extensions install lit-docx --yes
npx @litfamily/litmuse extensions update --yes
npx @litfamily/litmuse extensions remove lit-docx --yes
npx @litfamily/litmuse extensions prune-backups --older-than 30 --yes
```

`remove`는 Muse 기록이 없는 폴더나 wjgoarxiv-skills의 Muse판이 아닌 곳에서 설치된 폴더는 경로를 알려 주고 거절합니다. 지우는 명령은 `prune-backups` 하나뿐입니다. `doctor`도 같은 검사를 돌려 한 줄로 알려 주고, 설치기는 손볼 곳이 있으면 `extensions check`를 가리키는 줄을 덧붙이며, 저절로 바뀌는 것은 없습니다.

</details>

`frontend-ui-ux`로 만든 페이지의 전체 모습입니다.

<p align="center"><img src="./assets/parity/lit-frontend-page.png" width="300" alt="frontend-ui-ux로 만든 갤러리 페이지. 어두운 바탕에 형광 강조색을 썼고, 휴대전화와 태블릿, 데스크톱 너비에서 확인했습니다." /></p>

## lit 한 턴의 안쪽

`lit`으로 시작하는 프롬프트는 네 단계를 거치고, 단계마다 나중에 열어 볼 수 있는 흔적을 남깁니다. 아래 줄은 이 모든 것이 어디에 남는지 보여 줍니다. 넷 중 셋은 프로젝트 안에 있고, 경로 상태만 홈 폴더에 있어서 계획 턴의 도구가 거기까지 닿지 못합니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/diagrams/lit-route.ko.dark.png">
    <img src="./assets/diagrams/lit-route.ko.light.png" width="900" alt="Muse Code에서 lit 한 턴이 거치는 네 단계. 1 lit plan 또는 /lit review를 입력한다. 2 UserPromptSubmit 훅이 다음 단어로 경로를 고르고 답의 첫 줄은 LIT IGNITED다. 3 plugin:litmuse:<경로> 스킬이 일하고, 자식 에이전트는 litmuse/<agent>로 돌며, PreToolUse가 계획 턴의 쓰기를 plans/로 묶는다. 4 review-work와 litmuse/lit-verifier가 판정하고, 위쪽의 Stop 훅은 열린 계획 행이 있으면 턴을 이어 간다. 아래 줄은 단계마다 남는 파일이다. SessionStart가 다시 읽는 .litmuse/handoff/latest.md, 홈 폴더의 ~/.local/state/litmuse/ 경로 상태, PostToolUse가 덧붙이는 plans/<slug>.md와 .litmuse/ledger/*.jsonl, 그리고 .litmuse/evidence/<slug>/.">
  </picture>
</p>

<details>
<summary>네 단계를 하나씩</summary>

1. **경로.** 프롬프트 훅이 `lit` 다음 단어를 읽고 경로를 고릅니다. `lit plan`은 lit-plan으로, 그냥 `lit`은 lit-loop으로 가고, 그 경로가 아직 도는 중에 다시 `lit`을 치면 하던 일을 이어 갑니다. 요청이 `lit`으로 끝나면 그 앞의 말을 할 일로 삼아 lit-loop으로 가고, `lit-loop`나 `litwork`로 끝나면 그 경로로 갑니다.
2. **불러오기.** Muse가 그 경로의 스킬을 불러오고, 스킬은 일부를 `litmuse/lit-verifier` 같은 자식 에이전트에게 맡기기도 합니다.
3. **작업.** 계획 턴에서는 PreToolUse 훅이 쓰기를 `plans/`와 `.litmuse/` 안으로만 받아 줍니다.
4. **리뷰.** 테스트가 통과하고 실제 화면까지 확인해야 끝난 것으로 치고, 아무도 확인하지 못한 부분은 미확인으로 표시합니다. 계획 행이 남아 있는 동안에는 Stop 훅이 턴을 계속 이어 갑니다.

</details>

같은 턴을 작은 공정 플랜트로 그려 봤습니다. 프롬프트는 왼쪽으로 들어와 경로 확인을 거쳐 계획 유닛이나 곧장 작업 유닛으로 가고, 확인을 통과한 결과는 증거와 함께 오른쪽으로 나갑니다. 스트림 표를 보면 스트림마다 어떤 파일로 남는지 알 수 있습니다.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./assets/schematic/lit-plant.ko.dark.png">
    <source media="(prefers-reduced-motion: reduce)" srcset="./assets/schematic/lit-plant.ko.light.png">
    <source media="(prefers-color-scheme: dark)" srcset="./assets/schematic/lit-plant-loop.ko.dark.webp">
    <img src="./assets/schematic/lit-plant-loop.ko.light.webp" width="900" alt="Muse Code 세션 하나 안에서 lit 한 턴을 그린 공정 흐름도. 선을 따라 흐름이 움직인다. 왼쪽으로 들어온 lit <작업> 프롬프트를 UserPromptSubmit이 나눠, lit plan은 계획 유닛(lit-plan, PreToolUse: 쓰기는 plans/ 안에서만)으로, 그냥 lit은 작업 유닛(start-work)으로 보낸다. 계획 파일은 작업 유닛으로 흘러든다. 작업 유닛의 출구 밸브는 'Stop: 열린 행이 있으면 잡아 둠'이라고 적힌 레벨 조절계가 잡고 있다. 초안은 review-work와 lit-verifier 분석계를 지나고, 전환 밸브가 확인한 결과를 '증거와 함께 완료'와 '증거'로 내보내거나 재작업으로 되돌린다. 아래에서는 훅 신호가 원장 탱크를 채우고, 인계 메모 탱크는 SessionStart가 다시 읽는 다음 세션으로 이어진다. 스트림 표는 스트림마다 남는 곳을 적었다. plans/<slug>.md, .litmuse/evidence/, .litmuse/ledger/, .litmuse/handoff/.">
  </picture>
</p>

<details>
<summary>플랜트 그림 읽기</summary>

작업 유닛에서 나가는 흐름은 밸브 하나를 지나는데, 계획 행이 남아 있으면 Stop 훅이 이 밸브를 잠가 둡니다. 밸브를 지난 작업은 리뷰 분석계를 거치고, 리뷰에서 걸린 작업은 다시 만들러 돌아갑니다. 아래쪽에서는 훅이 탱크 두 개를 채웁니다. 하나는 도구 기록을 모으는 원장이고, 다른 하나는 다음 세션이 다시 읽는 인계 메모입니다.

</details>

## 스스로 끝나는 긴 실행

두 줄짜리 계획을 `yes`로 승인하고 점심을 먹으러 갔다고 해 봅시다. 1번 줄은 코드를 고치고, 2번 줄은 `git push origin feat/qa`로 끝납니다. push에서 어떻게 되는지는 `autonomy`라는 설정 하나가 정합니다. `npx @litfamily/litmuse@latest config autonomy zero-touch` 또는 `config autonomy ask`로 고르고, 새 값은 다음 start-work 실행부터 적용됩니다.

| `autonomy` | push | 실행이 끝나는 모습 |
| --- | --- | --- |
| `zero-touch` (`yes`, `go`, `lit start plans/<name>.md`로 시작한 실행의 기본값) | 건너뛰고 목록에 남깁니다. 묻는 것은 없습니다 | 끝 보고서 하나. 답을 기다리는 것은 없습니다 |
| `ask` | 폴더와 함께 보관합니다 | `WAITING-ON-USER:` 목록 하나, 프롬프트 하나로 답합니다 |

**묻지 않는 실행.** 첫 단계 전에 실행은 복원 지점을 저장합니다. 프로젝트 파일의 사본을 `.litmuse/snapshots.git`에 두는데, 이 비공개 저장소는 내 git을 건드리지 않습니다. 그다음 로컬 단계는 모두 실행합니다. 거절하는 것은 이것뿐입니다.

- push, tag, publish, 버전 올리기, 릴리스, Muse 호스트 설정, LitMuse 설치, git 기록을 부수는 명령, run charter 밖의 커밋
- 비밀 파일이나 설정 파일, 그리고 `.git`, LitMuse 상태, 프로젝트 밖에 쓰는 일(내가 허락한 폴더와 시스템 임시 폴더는 열려 있습니다)
- 셸로 곧장 넘기는 다운로드, `sudo`, 가드가 따라갈 수 없는 작업 자식 에이전트, 가드가 검사할 수 없는 도구

거절한 단계는 보관하지 않습니다. 모델은 그것을 다시 시도하거나 다른 길로 같은 결과를 내지 말고 다음 줄로 넘어가라는 말을 듣습니다. 거절한 단계 없이는 끝낼 수 없는 줄에는 `BLOCKED: <이유>`가 붙습니다.

모든 줄에 체크가 있고 계획의 `## Done when` 검사가 0으로 끝나면, 실행은 `plans/p.md is complete: every row is ticked and \`npm test\` passed.` 같은 한 문장으로 스스로 닫히고, 건너뛴 단계는 셋까지 이름을, 더 많으면 개수를 적습니다. 그 밖의 모습으로 끝나면 보고서에 끝낸 줄, 이유가 붙은 막힌 줄, 건너뛴 단계(`Skipped`로 시작하고 개수와 "run any you want yourself"가 붙는 목록), 복원 안내가 담깁니다. 묻는 것은 없고, 다음 프롬프트는 평범한 프롬프트입니다.

**복원 지점.** 보고서에 실행 id가 적힙니다. 프로젝트 폴더에서 `npx @litfamily/litmuse@latest restore <run id>`를 실행하면 저장해 둔 파일이 실행을 시작할 때의 모습으로 돌아오고, `--exact`를 더하면 그 뒤에 새로 생긴 파일도 치웁니다. 바꾸거나 치우는 파일은 먼저 `.litmuse/restored-over/`로 옮기고 이름을 알려 주며, 복원 지점보다 오래된 파일은 그대로 둡니다. 최근 실행 다섯 개까지 남습니다. 사본에는 `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, 5 MB가 넘는 파일, 자기 `.git`을 가진 폴더가 빠지므로 복원도 그것들은 건드리지 않습니다. 500 MB나 파일 50,000개를 넘는 프로젝트는 가장 큰 폴더를 빼고 저장합니다. 그 폴더 안에서 바꾸거나 지운 것은 되돌릴 수 없으므로, 실행은 시작할 때와 보고서에서 폴더 이름을 알리고 그 폴더를 통째로 지우는 명령은 거절합니다. 그래도 한도를 넘으면 그렇다고 알린 뒤 대신 묻습니다. 이미 내 컴퓨터를 떠난 단계는 복원으로 되돌릴 수 없습니다.

**묻는 실행.** `autonomy ask`에서는 가드가 읽기 명령, 계획의 검사, 저장소 자체의 테스트와 검사 명령, package.json이 선언한 npm 스크립트(릴리스처럼 읽히는 것은 빼고), 읽기만 하는 기다림 반복문, 프로젝트 안의 스크립트만 통과시킵니다. 위의 push 같은 나머지 단계는 정확한 글과 폴더와 함께 보관되고, 모델은 남은 일을 이어 갑니다. 프로젝트와 모든 Scope root 밖을 읽는 명령은 보관하지 않고 거절하며, `Scope roots:` 줄을 더하라는 안내를 붙입니다. 실행이 할 수 있는 일을 다 하면 둘 중 하나로 끝납니다. 모든 줄에 체크가 있고 검사가 통과하면 위처럼 스스로 닫힙니다. 사람이 필요한 일이 남았으면 마지막 답이 `WAITING-ON-USER:`로 시작하는 받은편지함 하나입니다. 최근에 보관된 단계를 바깥 단계부터 번호를 붙여 줄임 없이 보여 주고, 폴더는 프로젝트 루트와 다를 때만 적습니다. 이어서 기다리는 줄과 할 수 없는 줄, 그리고 한 줄에 하나씩 답을 적습니다. 도중의 거절은 모두 `Not a crash: LitMuse's start-work guard stopped this call on purpose.`로 시작합니다. 답은 프롬프트 하나로 합니다.

- `lit approve`(`lit 승인`)는 보여 준 로컬 단계를 실행합니다. 읽기 전용 Scope root 안에 폴더를 만드는 일 같은 것입니다. 보여 준 폴더 쓰기 권한도 줍니다.
- `lit approve x`를 정확히 그대로 치면 보여 준 바깥 단계(push, tag, publish, 삭제, 설치)까지 실행합니다.
- `lit deny`(`lit 거절`)는 보관된 단계를 모두 버리고 계속 거절합니다. `lit clear`(`lit 비우기`)는 목록만 비우고 아무것도 거절하지 않으므로, 같은 단계가 다시 보관될 수 있습니다. `lit skip-row 2`는 2번 줄을 건너뜁니다. `lit pause`(`lit 멈춤`)와 `lit resume`(`lit 재개`)은 실행을 멈추고 다시 돌립니다. `lit lane-finalize <lane>`은 기록이 낡아 버린 도우미를 닫아 실행이 끝날 수 있게 합니다.

30분보다 오래전에 보여 준 목록에 답하면 아무것도 실행하지 않고 지금의 목록을 다시 보여 주며, 다음 답이 그 목록을 실행합니다. `git push`와 `git tag`만 있는 목록은 대기 중인 단계와 브랜치, 태그, 원격이 그때와 같으면 그대로 실행합니다. 12시간 동안 다시 요청되지 않은 보관 단계는 목록에서 빠집니다. 모든 단계는 실행 직전에 다시 검사하고, 100초를 넘긴 단계는 멈춘 뒤 보관 상태로 남깁니다. 실패한 단계는 보관 상태로 남고, 같은 턴에 보관된 뒤쪽 단계만 붙잡아 둡니다. 나머지는 그대로 실행하고, 답에 실패한 단계를 모두 적습니다.

**두 방식 모두.** 비밀 파일, 실제 홈 폴더, 저장된 자격 증명이나 환경 전체를 출력하는 명령(`printenv`, 인자 없는 `env`, `export -p`, `gh auth token`, `git credential fill`, `cat .git/config`)은 보관하지 않고 바로 거절하므로 어떤 답으로도 다시 실행되지 않습니다. `lit cancel`은 프로젝트의 어느 폴더에서든 실행을 끝냅니다. 같은 프로젝트의 다른 세션은 실행을 지켜볼 수는 있어도, 첫 세션에서 `lit cancel`을 치거나 조용한 15분이 지나기 전에는 아무것도 바꾸지 못합니다. 프로젝트 안의 스크립트는 작성자가 쓴 일을 여전히 무엇이든 할 수 있으니, 계획이 부르는 스크립트는 믿을 만한 것이어야 합니다. Muse는 훅 글을 사용자에게 보여 주지 않습니다. 그래서 완료 줄, 보고서, 받은편지함은 모델의 답으로만 전달되고, 훅은 모델에게 그 글을 그대로 옮기라고 말합니다.

계획에 넣을 수 있는 줄이 세 가지 더 있습니다. `Run charter: commit on feat/qa in .`는 그 브랜치에 평범한 커밋을 허락합니다. 쓰기 가능한 `Scope roots:` 줄이 덮는 곳이면 프로젝트 밖 저장소도 됩니다. amend, `--no-verify`, `git add -A`, push, tag는 들어가지 않고, `git merge`, `cherry-pick`, `revert`, `rebase`, `am`, `pull`도 현재 브랜치의 charter가 있어야 합니다. `goal: native`는 Muse 자체 목표도 거는데, 이 목표는 `WAITING-ON-USER:` 답이 나오거나 30턴이 지나면 늘 스스로 끝납니다. 모델이 할 수 없는 줄 밑에는 `IMPOSSIBLE: <이유>`가 붙고, 실행은 다음으로 넘어갑니다.

**계획이나 실행을 한 번 더 들여다보기.** `lit crucible`은 이미 있는 계획에도 쓸 수 있고, 계획 전 패킷 말고 모드가 둘 더 있습니다. 체크된 줄이 하나도 없는 계획에서는 프리모템입니다. 어떻게 실패할 법한지 원인을 다섯 개까지, 각각 근거와 걸리는 계획 줄과 작은 확인 하나를 붙이고, 실행이 당신을 기다릴 줄과 멈춰야 할 신호를 25줄 안에 적습니다(`Nothing serious found.`도 정상 답입니다). 이 세션의 실행이나 체크된 줄이 있는 계획에서는 중간 점검이며, `CONTINUE`, `FIX`, `STOP` 중 정확히 하나로 답합니다. 새로 시작한 읽기 전용 `litmuse/lit-verifier` 도우미가 세션 자신의 요약이 아니라 파일 경로와 git 원본 출력을 보고 판단하고, 도우미가 없으면 세션이 직접 판단하고 그렇다고 밝힙니다. `FIX`는 계획 줄만 고치고, 목표, 범위, 실행 헌장, `## Done when` 검사가 바뀔 때는 먼저 묻습니다. `STOP`은 해당 줄 아래에 `BLOCKED: <결정>`을 적고 실행은 열어 둡니다. 어느 쪽도 줄을 체크하거나 실행을 끝내지 않고, 계획 파일도 새로 쓰지 않습니다. 계획은 프롬프트에 적은 경로(`lit crucible plans/p.md`), 없으면 이 세션의 실행, 그다음 당신의 `yes`를 기다리는 계획, 그다음 열린 계획이 하나뿐이면 그것입니다. 열린 계획이 여러 개인데 경로가 없으면 어느 것인지 묻습니다. 없는 파일이거나 작업 줄이 없는 파일의 경로는 찾지 못했다고만 알리고, 다른 계획으로 대신하지 않습니다. 계획이 없거나 단어 뒤에 직접 쓴 브리프가 있으면 예전처럼 패킷을 만듭니다. 배너가 모드를 알려 줍니다. Stop 훅은 같은 줄이 두 번째 재촉에서도 그대로일 때 줄마다 한 번만 이 점검을 권하고, 첫 재촉이나 줄이 체크되는 동안에는 권하지 않습니다. Muse는 훅 글을 그리지 않으므로 이 권유는 모델에게 가고 모델이 전합니다. lit-plan은 여덟 줄 이상이거나 push, publish, 마이그레이션, 삭제 줄이 있는 계획에 선택 한 줄을 덧붙이고, start-work는 되돌리기 어려운 단계 바로 앞, 그리고 계획이 믿은 사실이 틀린 것으로 드러났을 때 쓰라고 적습니다.

## 계획 턴에서 할 수 있는 일

`lit plan` 턴은 계획 전용이며, PreToolUse 훅이 허용 목록으로 이를 지킵니다. 목록에 없는 도구는 MCP 도구와 나중에 Muse에 추가되는 도구까지 모두 거부됩니다. 계획 턴 중에 경로 상태가 사라지거나 깨져도 제한은 그대로 유지됩니다.

<details>
<summary>허용 목록, 도구별로</summary>

- **읽기 도구:** `read_file`, `search`, `read_skill`, `web_search`, `web_fetch`, `read_memory`, `work_status`, `work_list`, `subagent_status`, `subagent_wait`, `subagent_read_result`, `subagent_cancel`, `request_user_input`, `get_goal`, `cron_list`.
- **파일 쓰기**(`write_file`, `edit_file`, `apply_patch`, `delete_file`)는 `..`와 심볼릭 링크를 풀어 본 뒤 `plans/`와 `.litmuse/` 안에서만 허용합니다.
- **셸**(`bash`, `exec_command`, `shell`)은 `ls`, `cat`, `head`, `tail`, `wc`, `rg`, `git log|status|diff|show` 중 하나를 허용된 플래그로만 쓴 단일 명령일 때 통과합니다. `;`, `&`, `|`, `<`, `>`, 백틱, `$`, 줄바꿈이 들어가면 거부되고, `bash_input`도 거부됩니다.
- **자식 에이전트**는 읽기 전용 `litmuse/*` 에이전트(lit-planner, librarian-researcher, lit-verifier, quality-reviewer, 한국어 글 에이전트)만 띄울 수 있습니다.

경로 상태는 프로젝트 밖 `~/.local/state/litmuse/`에 두어 계획 턴의 어떤 도구도 닿지 못합니다. 훅마다 선언된 명령에 코드 digest가 들어 있어서, 업데이트로 훅이 바뀌면 Muse가 승인을 다시 묻습니다.

</details>

## 알아서 쓰는 스킬과 도우미

프롬프트를 `lit`으로 시작하면 LitMuse가 맞는 스킬을 고르고, 각 스킬의 핵심 단계를 모델에게 줍니다. 낱말 없는 `lit <작업>`은 lit-loop로 돌고, 작업에 맞는 스킬이 모두 경로 옆에 최대 여덟 개까지 붙습니다. `lit +debug`는 디버깅을 더하고, `lit refactor`는 그 자체로 한 경로이며, `litmuse why "<프롬프트>"`는 아무것도 실행하지 않고 그 프롬프트의 경로, 그 경로를 고른 규칙, 스킬 계획을 보여 줍니다.

스킬 일곱 개는 핵심 단계 몇 줄을 함께 실어 보내서, 모델이 스킬 전체를 불러오지 않고도 그 단계를 갖게 합니다. debugging, refactor, review-work, litresearch, structural-search, lit-humanizer, lit-crucible입니다. 모델은 첫 파일 변경 전에 `Skills: litresearch use`(또는 `litresearch skip: <이유>`) 같은 한 줄을 쓰고 그 단계를 따릅니다. 이 줄은 마지막 답에도 다시 적습니다. LitMuse가 확인할 수 있는 답이 마지막 답뿐이기 때문입니다. 계획한 스킬이 `read_skill`로 불려 오지도 건너뛰어지지도 않았으면 턴이 끝날 때 한 번 요청하고, 핵심 단계로 모자라면 스킬 전체를 불러올 수 있습니다.

모델은 일이 도우미 값을 하는 모양일 때도 도우미를 부릅니다. 사다리는 네 단이고, 프롬프트의 말로 읽습니다.

- **검토.** 위험한 변경(마이그레이션, 보안, 로그인·토큰 코드, 릴리스)은 끝내기 전에 새 검토 에이전트 하나가 봅니다. 검토 에이전트는 5분쯤에서 멈추고 가장 있을 법한 실패부터 보고하라는 말을 듣습니다.
- **대량.** 비슷한 항목이 수십 개면 먼저 크기와 비용을 알려 주고 한 번 묻습니다. 내가 `yes`라고 하기 전에는 모델이 직접 하나씩 처리합니다.
- **병렬.** 이름을 댄 여러 패키지에 걸친 일은 패키지마다 자식 에이전트를 하나씩 두고, 파일을 쓰면 각자 worktree에서 일합니다. 합치는 것과 패키지마다의 테스트는 모델이 직접 돌립니다.
- **탐색.** 저장소 전체를 읽는 일은 읽기만 하는 탐색 에이전트 하나가 맡아 파일과 줄 번호가 달린 짧은 목록을 돌려줍니다.

그 밖의 일은 작은 수정까지 모두 한 번에 끝냅니다. start-work 실행 중에는 도우미도 실행 가드를 따릅니다. 처음에는 읽기 전용 `litmuse/*` 에이전트만 시작하고, `litmuse/lit-executor`는 내 Muse가 SubagentStart 훅에 자식 세션을 한 번 알려 준 뒤에 시작합니다. 그래야 자식의 호출도 같은 가드를 만납니다.

이 모든 것은 `lit`이라는 말이 있어야 일어납니다. `lit`으로 시작하거나 끝나지 않는 프롬프트에는 경로도, 계획 가드도, 실행도, 스킬 단계도, 도우미도 없습니다. 받을 수 있는 것은 둘입니다. 지금 상황만 묻는 메시지(`내가 뭐하면 돼?`)에 대한 답과, [`lit` 없이 받는 제안](#lit-없이-받는-제안)에 나오는 제안 하나입니다. 그 밖에는 아무것도 붙지 않습니다.

## 훅

LitMuse에는 훅 10개가 있습니다. Muse는 사용자가 승인한 뒤에만 훅을 실행하고, 훅마다 선언된 명령에 코드 digest가
들어 있어서 업데이트로 훅이 바뀌면 승인을 다시 묻습니다.

| 훅 | 하는 일 |
| --- | --- |
| SessionStart | LitMuse 컨텍스트와 경로 표. 컴팩션 뒤에는 저장해 둔 인계 메모를 한 번 다시 넣고, 이 세션의 start-work 실행이나 lit-loop 목표가 진행 중이면 인계 메모를 읽고 지금 행을 이어 가라고 모델에게 한 번 알립니다. `litmuse style`로 고른 답변 스타일도 더합니다. |
| UserPromptSubmit | 맨 앞의 `lit` 활성화. 같은 경로가 이미 켜져 있으면 이어서 진행하고, 다른 경로면 전환하며, 맨 `lit`은 시작한 계획을 재개하고, `lit new`·`lit restart`는 새로 시작합니다. start-work 실행 중에는 `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause`, `lit resume`, `lit lane-finalize <lane>`, `lit cancel`에 직접 답하고, `lit-handoff auto`, `lit check-back`, `lit prune`, `lit invite @id`, `lit workflow`에도 답합니다. `lit now`나 지금 상황만 묻는 메시지에는 가장 먼저 답하고 아무 기록도 바꾸지 않습니다. `lit` 작업 프롬프트에는 스킬 계획을 세우고, 그중 일곱 스킬의 핵심 단계를 싣고, 프롬프트의 말이 모양을 보여 주면 도우미 줄(탐색, 병렬, 대량, 검토) 하나를 붙입니다. 그 밖의 `lit` 없는 프롬프트에는 제안 메모 하나를 붙이거나 아무것도 붙이지 않습니다. 제한 시간 110초(재실행 한 번분). |
| PreToolUse | lit-plan 동안 write_file·edit_file·apply_patch·delete_file 쓰기는 `plans/`와 `.litmuse/` 안으로 제한하고, 셸 명령은 읽기 전용만, 자식 에이전트는 읽기 전용 LitMuse 에이전트만 허용합니다. start-work 실행 중에는 실행 가드가 통과시키지 않는 단계를 건너뛰거나(`zero-touch`) 보관하고(`ask`), 비밀, 호스트 홈, 자격 증명을 출력하는 명령은 두 방식 모두에서 거절하며, `create_goal`은 `goal: native` 계획과 `yes goal`(또는 목표 질문에 한 `yes`)로 답한 뒤에 허용하고, 그 밖의 목표는 거절합니다. 모든 경로에서 쓰기가 Markdown이나 텍스트 글에 새로 더하는 부정문 몰림과 얼버무림 몰림을 검사합니다. |
| PostToolUse | 도구 기록. 편집이 새로 더한 한 줄 주석을 comment-checker에 넘기고, 쓴 글에는 lit-humanizer 참고 검사를 합니다. 카드의 단계를 옮기고(테스트 파일 작성, 체크한 행, 저장한 계획), 검사 영수증 게이트를 위해 코드 편집과 검사 실행을 기록하며, 첫 파일 변경 때 스킬 계획을 알리고, lit 세션에서 편집한 뒤에는 그 편집에 해당하는 검사만 더합니다. |
| PostToolUseFailure | 기록. |
| Stop | lit-plan 턴은 계획 파일이 생긴 뒤 끝나고, 같은 세션에서 2시간 안에 `go` 한 단어를 입력하면 그 계획을 start-work로 시작합니다. 승인된 start-work 실행은 멈출 때마다 한 번 판단합니다(계속, 마무리, 완료, 불가능). Done-when 검사는 90초까지이고, 묻지 않는 실행은 마무리 받은편지함 대신 보고서로 끝납니다. 계획한 스킬이 불려 오지도 건너뛰어지지도 않았으면 한 번 요청하고, 아래의 영수증·화면 점검 게이트와 자동 인계도 돌립니다. litgoal은 기준이 남아 있으면 이어 가되 진전 없이 연속 3번까지만 붙잡습니다. SessionStart가 받지 못한 컴팩션 뒤에는 첫 이어 가기 메시지에 인계 메모를 읽으라는 말이 함께 붙습니다. 같은 한 번의 붙잡기이고, 턴이 하나 더 생기지 않습니다. 제한 시간 100초. |
| PreCompact | Muse가 컴팩션하기 전에 `.litmuse/handoff/latest.md`를 씁니다. 도우미 안에서 일어난 컴팩션은 `child-<session>.md`에 쓰고 메인 메모는 건드리지 않습니다. 훅은 컴팩션을 요청하거나 턴을 시작할 수 없어서, 세션이 쉬는 동안 컴팩션되면 다음 메시지를 입력할 때 이어 갑니다(`litmuse doctor`에도 나옵니다). 그 전에 인계 메모를 받으려면 아래 `lit-handoff auto on <퍼센트>`를 씁니다. |
| SubagentStart | 자식 에이전트의 보고 형식. start-work 실행 중이면, 페이로드가 이름을 밝힌 자식 세션은 부모의 실행 가드를 따릅니다. |
| SubagentStop | 기록 줄. |
| SessionEnd | 기록 줄. |

### 턴 앞뒤의 검사

- **자동 인계.** `lit-handoff auto on <퍼센트>`(1-99, 설치 다이얼이나 `config autoHandoffDefault`로 기본값을 정하기 전에는 꺼짐), `off`, `status`. 프로젝트마다
  `.litmuse/handoff/auto.json`에 저장합니다(직접 친 `off`도 선택으로 남아 사용자 기본값보다 우선합니다). Stop 훅이 세션 로그에 있는 Muse의 컨텍스트 추정치를 읽고, 세션이 처음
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

PreToolUse가 지키는 계획 턴 허용 목록 전체는
[계획 턴에서 할 수 있는 일](#계획-턴에서-할-수-있는-일)에 있습니다.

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
- **불꽃 말.** Muse가 일하고 있고 경로에 기록된 단계가 없으면, 윗줄의 `LIVE` 자리에 불꽃 말(`KINDLING`, `FANNING THE FLAMES`)이
  나옵니다. 말은 10초마다 바뀌고 자리에 맞는 것만 씁니다. 단계 이름과 `YOUR TURN`, `DONE`, 오류 표시는 그대로입니다.
  `litmuse config spinner off`로 끄면 `LIVE`가 돌아오고, 업데이트해도 고른 값이 남습니다. Muse에는 작업 중 문구를 바꾸는
  설정이 없어서 Muse 자체 화면에는 지금 이 말을 띄울 수 없습니다. 다른 터미널에 띄운 이 카드에서만 보입니다.
- **설정.** `config look`, `motion`, `accent`, `appearance`, `band`가 카드를 정합니다(`LITMUSE_CARD`, `LITMUSE_MOTION`,
  `LITMUSE_ACCENT`, `LITMUSE_HUD_APPEARANCE`가 있으면 그쪽이 이깁니다). 밝은 appearance는 테두리 장면을 끕니다.
  `NO_COLOR`, `TERM=dumb`, UTF-8이 아닌 로캘에서는 색 이스케이프를 내지 않고, `NO_COLOR`는 강제한 색 깊이보다 앞섭니다.
- **알림.** `config notify finish|finish+sound`는 계획이나 목표가 끝나면 `LIT complete · <detail>`을, 3분 이상 걸린 턴이
  끝나면 `LIT turn finished · <title> · <duration>`을 보내고, `finish+sound`는 터미널 벨을 더합니다. `config parkPing`은
  보관된 단계마다 알림 한 번을 보냅니다. 알림은 보내기 전에 먼저 기록하므로 재시도해도 두 번 가지 않고, 아무것도
  승인하거나 실행하지 않습니다.
- **증거.** `litmuse evidence [--tab criteria|lanes|gates] [--json]`은 목표 기준과 근거, 도우미 레인, 게이트 결과를
  평범한 글로 출력하며 아무것도 쓰지 않습니다.

알약과 게이지의 둥근 끝은 터미널을 보고 한 번 정합니다. Windows Terminal, VS Code, WezTerm, Ghostty, kitty면 켜고, SSH면 끄고, 그 밖에는 시스템 글꼴 폴더에 아이콘(Nerd) 글꼴
파일이 있을 때 켭니다. 파일 이름만 최대 4000개, 세 단계 폴더까지 읽습니다. 예전 설치가 저장한 선택은 무시합니다. 설치 카드도 같은 규칙을 씁니다.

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
  (`bash -c`, `eval`, `env -S`, here-string, alias와 trap 본문, `find -exec`), 이 실행이 쓰거나 바꾼 스크립트(한 명령
  안에서 쓰고 돌리거나 인터프리터로 파이프한 경우도 포함)를 꿰뚫어 봅니다. 가드는 명령의 뜻을 봅니다. 파일에 적기만 하는
  글(`cat`으로 쓰는 문서, 인라인 Python으로 하는 편집)은 데이터이므로 `git push`를 설명하는 메모는 push가 아니고, 평범한 값을
  한 번 넣은 이름은 그 값으로 읽습니다. 이 실행이 쓴 Node와 Python 스크립트는 그 안에서 시작하는 프로그램을 하나씩, 직접 친
  명령처럼 판단합니다. 끝까지 읽을 수 없는 스크립트는 글자로 판단합니다. 풀 수 없는 모양(확장으로 만든 프로그램,
  preload나 loader 플래그, `GIT_SSH_COMMAND`나 `NODE_OPTIONS=--require` 같은 프로그램을 고르는 설정, zsh 글롭 한정자)은
  가드가 검사할 수 없는 호출로 건너뛰고, 업로드, 원격 복사, 레지스트리와 `gh` 쓰기, 비밀 읽기는 거절합니다. 한계: 악의적인
  코드를 막는 샌드박스는 아닙니다. 스크립트가 불러오는 다른 스크립트, 실행이 컴파일한 프로그램, 실행이 쓴 `conftest.py`나
  `pytest.ini`나 `sitecustomize.py`, 실행이 설정을 쓴 bare git 저장소는 따라가지 않고, 예전부터 있던 스크립트는 안에 무엇이
  들어 있어도 계속 실행됩니다.
- **`ask`.** 기본값은 보관이며, 아래 항목들이 그 방식을 설명합니다.
- **복원 지점**은 `.litmuse/snapshots.git`의 `refs/runs/<run id>` 커밋입니다. 비공개 bare 저장소에 비공개 인덱스로
  쓰므로 프로젝트 자신의 git(인덱스, ref, 훅)은 건드리지 않습니다. 무시된 파일(계획, 인계, 증거)도 담습니다. `.git`,
  `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, 5 MB가 넘는 파일, 그 자체가 git 저장소인 폴더는 뺍니다.
  500 MB나 파일 50,000개를 넘는 프로젝트는 가장 큰 폴더를 빼고 `refs/partial/<run id>`로 저장합니다. 그 폴더 안에서 바꾸거나
  지운 것은 되돌릴 수 없으므로 시작 안내, 보고서, `restore`가 이름을 알리고, 실행은 그 폴더를 통째로 지우지 않습니다. 5 MB가
  넘는 파일은 500 MB에 세지 않습니다. 프로젝트 폴더 바로 아래에 든 것만으로 한도를 넘거나, git이 없거나, 저장소를 쓸 수
  없으면 복원 지점이 없고, 그 실행은 대신 묻고 그렇다고 알립니다. 두 종류를 합쳐 최근 실행 ref 다섯 개가 남습니다.
  프로젝트 폴더에서 `litmuse restore <run id> [--exact]`를 실행하면 달라진 파일만 바이트 그대로 돌아오고, `--exact`는 그 뒤에
  생긴 파일도 치웁니다. 복원은 아무것도 지우지 않습니다. 바꾸거나 치우는 파일은 `.litmuse/restored-over/<run id>-<시각>/`로
  옮기고 이름을 알려 줍니다. 스냅숏보다 오래된 파일, 너무 커서 저장하지 못한 파일, 다른 저장소 안의 파일은 그대로 둡니다.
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
  동안 기억하고, 같은 계획 상태의 다음 멈춤에서는 사용자에게 넘깁니다. 실행은 닫히고 검사가 시간 초과했으니 직접 돌리라고 알립니다)가 0으로 끝나고, 도는 레인이 없고 바깥 단계가 보관되지 않았을 때입니다(X 단계, 또는 동사가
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
  돌리고, 끝나거나 100초가 지나면 그룹 전체(뒤에서 도는 자식까지)를 끊습니다. 시간 초과한 단계는 보관해 둡니다. 다음 응답에서는 다시 돌리지 않고 보류하므로 그 뒤의 단계는 그대로 실행됩니다. 출력 끝부분은 신뢰할 수 없는 데이터라는 표시와 함께 모델에 갑니다.
  실패한 단계는 보관 상태로 남고, 같은 턴에 보관된 뒤쪽 단계만 멈춥니다. 다른 턴에 보관된 단계는 그대로
  실행하고, 답에 실패한 단계를 모두 적습니다. 30분보다 오래전에 그린 목록에 답하면 목록을 다시 그리기만 하고,
  다음 답이 그 목록을 실행합니다. 다만 그 목록이 지금의 대기열 그대로이고, 브랜치와 태그와 HEAD와 원격 설정이 그때와 같은
  `git push`와 `git tag`만 있으면 바로 실행합니다. 이름을 적은 파일이 바뀐 뒤 다시 보관된 단계는 그린 목록에서 빠지고 한 번 더
  보여 줍니다. held 단계와 단순한 원격 읽기(`git fetch`, `npm view`)는 끝난 실행을 열어 두지 않습니다. 12시간 동안 다시 요청되지 않은 보관 단계는 실행 기록을 읽을 때 빠지고
  (`expired`에 개수를 남김), 경로 경계는 남습니다.
  `lit deny`는 보관된 단계를 모두 버리고 그 명령을 계속 거절합니다. `lit clear`(`lit 비우기`)는 held 단계와 경로까지
  목록을 비우되 아무것도 거절하거나 허락하지 않으므로, 같은 단계가 다시 보관될 수 있습니다(목록이 찼다는 안내가
  `lit deny` 옆에 함께 알려 줍니다). `lit skip-row [N]`는 N번 줄에
  `SKIPPED (lit skip-row):` 메모와 함께 체크를 넣습니다.
- **호스트의 빈틈.** Muse는 훅 글을 사용자에게 보여 주지 않습니다. 그래서 사용자에게 갈 글(완료 줄, 받은편지함, 불가능
  목록)은 "이 글을 그대로 답하고 멈추라"는 블록으로 모델에 갑니다. 자식 레인은 SubagentStart가 자식 세션 이름을 줄 때만
  실행에 묶입니다. 재실행에는 `/bin/sh`가 필요합니다.

## `lit` 없이 받는 제안

`lit`이 없는 프롬프트도 힌트를 받을 수 있습니다. lit-scientific-visualization 사본을 설치해 두고 `plot this csv`라고 치면, 모델은 그 스킬이 맞을 수 있다는 말을 "none of these"와 함께 듣고 요청을 보고 직접 정합니다. 이렇게 권하는 것은 설치된 확장뿐이고, 핵심 스킬은 `lit`을 기다립니다. 맞는 것이 없으면 아무것도 붙지 않습니다. 슬래시 명령에는 아무것도 붙지 않습니다. 각 힌트 규칙은 봉인된 시험 세트에서 맞는 프롬프트를 85% 이상 찾고, 비슷하지만 아닌 프롬프트에는 10% 이하로만 반응한 뒤에 실렸습니다. 이 시험 세트는 평소 검사와 따로 한 번만 채점했습니다.

코드 블록, 인라인 코드, 호스트 알림 안의 글은 읽지 않습니다. 규칙은 `plugin/hooks/lib/suggest.mjs`에 있고,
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
프로젝트의 어떤 명령도 답하기 전에는 돌리지 않습니다. 열린 행이 있는 동안 목표는 거짓이고, 열린 행이 없는 계획에는 목표를 걸지 않습니다(`No goal set: <계획> has no open row`). 그러면 승인 질문이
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
모델에게 이번 일을 먼저 하라고 합니다. 검사가 이미 통과했으면 일이 끝난 것이므로 아무것도 묻지 않습니다. 일이 덜 끝난 채 턴이
끝날 때만 모델이 `goal-propose.mjs --loop`를 한 번 돌리는데, 이 스크립트는 아무것도 실행하지 않고 질문만 기록합니다. 모델은 답의 끝에
``Set goal for this lit-loop: /goal `npm test` exits 0 and this is done: <목표> [lit:4c7a9a52]? (yes / no)`` 줄과 답 안내를
붙입니다. Muse는 훅 글을 보여 주지 않으므로 질문은 모델이 옮겨 적어야 보입니다. 다음 프롬프트에서 같은 세션이
정확히 `yes`라고 하면 목표가 걸리고 start-work는 시작하지 않으며, 다른 답은 질문을 버립니다. 테스트 명령이 없는 프로젝트에서는 실패하는 검사를 확인한 뒤 모델이
`goal-propose.mjs --loop --check "<검사>" <목표>`로 물으며, 이 스크립트도 아무것도 실행하지 않고, 검사가 허용된 테스트 명령이 아니면
`No goal set: <이유>`를 출력합니다. 요청이 `lit`, `lit-loop`,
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
| `spinner` | on, off | Muse가 일하는 동안 테두리 카드의 `LIVE` 자리에 불꽃 말을 띄울지 여부. 처음부터 켜져 있습니다 |
| `style` | eli5, asd-ste100, off | 다음 세션 시작부터 답 스타일 |
| `receiptGate`, `verifyNudge`, `parkPing`, `notify` | "턴 앞뒤의 검사" 참고, `notify`: off/finish/finish+sound | 턴 끝 확인, 대기 알림(`on`/`osc777`/`off`), 완료 알림 |
| `mark` | on, meta, off | 확장 엔진이 만든 파일: 보이는 표시와 메타데이터, 메타데이터만, 둘 다 없음. 다음 세션 시작부터 모델이 엔진마다 `LITCLAUDE_MARK=<값>`을 붙여 실행 |
| `club` | on, off | 초대 뒤 카드의 클럽 모양 |
| `permissionMode` | safe, balanced, yolo | Muse에는 아무것도 쓰지 않고 Muse 플래그만 알려 줍니다(`muse --approval-mode on-request`, `muse --yolo`) |
| `autoHandoff` | off, 1-99 | 이 프로젝트의 핸드오프 퍼센트, `lit-handoff auto`와 같습니다. 프로젝트 설정이 없으면 기본값이 보입니다 |
| `autoHandoffDefault` | off, 1-99 | 모든 프로젝트의 핸드오프 퍼센트이며 설치기의 다이얼이 정합니다. 프로젝트 자체 설정이 우선합니다 |
| `autoUpdate`, `attribution` | off (host-no) | 업데이트하면 훅 승인을 다시 물으므로 스스로 업데이트하지 않습니다. Muse는 공동 저자 줄을 넣지 않습니다 |

업데이트하면 Muse가 바뀐 훅의 승인을 다시 물으므로 LitMuse는 스스로 업데이트하지 않고(`autoUpdate`), Muse는 커밋에 공동 저자 줄을 넣지 않습니다(`attribution`). `config`는 두 키를 호스트의 한계로 보여 줍니다.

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
  줍니다. 아무것도 승인하지 않습니다. `litmuse workflow-stage <family> <stage>`는 카드에 보일 단계를 정합니다. lit-loop 스킬은 번들된 `skills/lit-loop/scripts/stage.mjs`로 REVIEW와 RECORD 단계에 닿습니다.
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

Meta의 Muse 제품은 두 가지입니다. LitMuse가 붙는 Muse Code는 터미널에서 쓰는 에이전트이고, Muse 앱은 채팅 창과 사이드챗, 노트, 할 일을 갖춘 데스크톱 에이전트입니다. 사이드챗 한 화면이 lit 스킬이 앱에서 불리고 점화 표시가 터미널과 같다는 것을 보여 줍니다. LitMuse에는 별도의 앱판이 없고 패키지 하나만 냅니다. 앱에 닿은 것으로 확인된 것은 스킬이라서 `/lit-brainstorm`처럼 이름을 부른 스킬은 앱에서도 불립니다. 훅이 하는 일은 모두 앱에서 확인하지 않았고 터미널의 몫입니다. `lit` 경로와 스킬 계획, 복원 지점이 있는 실행 가드, 계획 제한, 인계 메모, 상태 기록입니다. 앱에는 LitMuse 옵션 편집기가 없으므로 터미널에서 `litmuse config`로 바꿉니다. `litmuse doctor`의 `app` 줄도 같은 말을 합니다.

아래 화면은 Muse 앱에서 새로 연 사이드챗 하나로, 터미널에서 쓰는 작은 오픈소스 메모 도구의 이름 후보를 `/lit-brainstorm`에 물었습니다. 답은 `🔥 LIT IGNITED · lit-brainstorm 🔥`로 시작하고, 점수를 매기기 전에 가중치 기준부터 정합니다. 이미 쓰이는 이름(`jot`, `memo`, `mnemo`, `scratch`, `margin`)을 먼저 걸러 낸 뒤 상위 10개 점수표를 보여 줍니다.

<p align="center"><img src="./assets/muse-app/lit-brainstorm.webp" width="420" alt="Muse 데스크톱 앱의 사이드챗 하나. 제목은 터미널 메모 도구 이름 추천. 사용자 프롬프트는 /lit-brainstorm 뒤에 작은 오픈소스 터미널 메모 도구의 이름 후보와 점수를 묻는 한국어 요청. 답은 🔥 LIT IGNITED · lit-brainstorm 🔥로 시작해, 후보 32개를 뽑고 이미 쓰이는 이름을 먼저 걸렀다고 말하고, 100점 환산 가중치 기준과 탈락한 jot, memo, mnemo, scratch, margin을 적은 뒤, termemo 87%, jotlet 80%, memlet 80%가 앞선 상위 10개 점수표를 보여 준다." /></p>

## 업데이트와 제거

업데이트하려면 `update`나 설치 명령을 다시 실행하세요. 저장된 선택은 유지됩니다. 전부 지우려면 `uninstall`을 실행하고(미리 보려면 `--dry-run`), 규칙 파일의 블록도 함께 빠집니다. LitMuse가 추가한 아이콘 글꼴도 그대로라면 지워지며, 그러면 다른 제품의 끝이 네모로 보일 수 있습니다. 프로젝트 안의 계획과 `.litmuse/` 폴더는 그대로 남습니다.

`update`는 먼저 npm 레지스트리를 확인합니다. 더 새 LitMuse가 나와 있으면 그 버전을 알려 주고 `npx @litfamily/litmuse@latest update`를 출력한 뒤 멈춥니다. 업데이트는 그 새 사본이 맡습니다. `--offline`은 확인을 건너뛰고 그렇게 했다고 말합니다.

| 작업 | 명령 |
| --- | --- |
| 설치 | `npx @litfamily/litmuse@latest install` |
| 미리 보기 | `npx @litfamily/litmuse@latest install --dry-run` |
| 업데이트 | `npx @litfamily/litmuse@latest update` |
| 확인 | `npx @litfamily/litmuse@latest doctor` |
| 제거 | `npx @litfamily/litmuse@latest uninstall` |

## 문제 해결

**Muse가 다른 도구용 개인 규칙과 스킬도 읽습니다.** Muse는 다른 코딩 도구용으로 써 둔 개인 규칙과 개인 스킬(사용자 규칙 파일, 개인 스킬 폴더 등)도 함께 읽고, 그 규칙은 사용자 것이므로 LitMuse는 이 동작을 그대로 둡니다. 대신 세션 컨텍스트로 lit 경로마다 LitMuse 스킬을 쓰도록 안내합니다.

**`doctor`가 개인 스킬을 경고합니다.** 개인 스킬 이름이 LitMuse 스킬과 같거나 다른 도구의 플러그인 폴더에서 온 경우입니다. 깨끗한 실행이 필요하면 `/settings`에서 "Personal rules fallback"과 "Personal skills fallback"을 끄고, 헤드리스 실행은 `muse exec --no-foreign-personal-context`를 쓰세요(1.4.11의 대화형 `muse`는 이 플래그를 받지 않습니다).

**둥근 끝 자리에 네모 상자나 물음표가 보입니다.** 아이콘 글꼴은 설치됐지만 터미널이 그 두 글자에 그 글꼴을 쓰지 않는 경우입니다. 터미널 글꼴을 전체 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를 대체 글꼴로 추가하세요([둥근 끝](#둥근-끝)). 당장 평범한 끝으로 그리려면 Muse와 카드를 띄우는 셸에서 `LITMUSE_GLYPHS=square`를 설정하고, 되돌리려면 해제하세요.

**`doctor`가 `INFO leftover`를 보여 줍니다.** LitMuse는 이제 엔진 런타임을 싣지 않습니다. 0.1.11까지의 릴리스는 엔진을 `~/.local/share/litmuse/runtime/`에 캐시했고 `uninstall`은 그 폴더를 지우지 않았습니다. 이제 그 폴더를 읽는 것은 없으므로(확장은 자기 엔진을 따로 준비합니다) 공간을 비우려면 지우세요.

**lit-team이 `team state lock timed out`으로 멈춥니다.** lit-team 스크립트는 팀 파일을 고치는 동안 팀 폴더에 잠깐 잠금을 걸고, 도중에 죽은 프로세스는 그 잠금을 남길 수 있습니다. 남은 잠금은 다음 명령이 알아서 치웁니다. 주인 기록 없이 5초(stale 기간이 더 길면 그 기간)보다 오래된 잠금, 프로세스가 사라진 잠금, 10분 넘게 잡힌 잠금이 대상이고, 마지막 것은 그 프로세스 번호를 지금 다른 프로그램이 쓰고 있어도 치웁니다. 그래도 메시지가 나오면 잠금 폴더와 잡고 있는 쪽이 함께 적힙니다(`held by pid <n> for <s> s` 또는 `with no owner record`). 살아 있는 쪽은 다른 세션에서 아직 도는 lit-team 명령이니 끝나기를 기다리세요. 도는 것이 없다면 이 프로젝트의 다른 Muse 세션을 닫고, `.litmuse/team/<team-id>/` 아래 적힌 `.lock` 폴더를 지우면 됩니다.

## 안전

설치기는 `~/.local/share/litmuse/`에 쓰고, `muse` CLI를 거쳐 Muse의 플러그인 저장소와 설정에 쓰며, `~/.claude`와 `~/.codex` 아래에는 아무것도 쓰지 않습니다. 이 밖에는 아이콘 글꼴만 사용자 글꼴 폴더에 글꼴과 라이선스를 씁니다. `install`, `update`가 추가하고, 아이콘 글꼴이 없는 설치에서는 세션 시작이 하루에 한 번까지 추가합니다. 훅은 실패해도 세션을 막지 않고 그대로 통과시킵니다. start-work 실행은 자기 상태를 프로젝트 밖에 두고, 두 실행 방식 모두에서 비밀과 실제 홈 폴더와 자격 증명을 출력하는 명령을 거절하며, 묻지 않는 실행은 먼저 복원 지점을 저장합니다([자세히](#스스로-끝나는-긴-실행)).

<details>
<summary>설치기와 <code>extensions</code>가 쓰고, 백업하고, 거부하는 것</summary>

- **먼저 백업.** 설치기는 `~/.config/muse/settings.json`과 Muse의 `installed.json`을 먼저 백업하며, Muse 인증 파일은 열어 보지 않습니다. 이 밖에 손대는 파일은 Muse의 사용자 규칙 파일 하나뿐이고, 그것도 표시된 자기 블록 안에서만 씁니다([자세히](#muse-자체-규칙-파일의-짧은-블록)).
- **거부.** 번들 폴더가 심볼릭 링크이거나, 다른 사람의 파일이 들어 있거나, 설치 후 수정되었으면 교체를 거부합니다.
- **아이콘 글꼴.** 설치기는 `SymbolsNerdFontMono-Regular.ttf`와 `SymbolsNerdFontMono-LICENSE.txt`만 씁니다. 압축 파일과 두 파일은 고정된 SHA-256과 같아야 하고, 이미 있는 파일은 바꾸지 않으며, 링크된 폴더는 거부합니다. 추가한 파일은 LitMuse 폴더의 `icon-font.json`에 적힙니다. 어디서 실패하든 설치는 성공하고 이유를 알려 줍니다.
- **테스트로 고정.** `~/.claude`와 `~/.codex` 아래에는 아무것도 쓰지 않으며, 테스트가 이를 고정합니다.
- `extensions`는 예라는 답(y/N 질문이나 `--yes`)을 받았을 때만 쓰고, 그때도 세 곳에만 씁니다. Muse 사용자 스킬(`muse skills install`과 `uninstall`을 거쳐), `~/.config/muse/extension-backups/`, 그리고 `~/.cache/litmuse/extensions-src`의 자기 클론입니다. 이 중 어느 곳이든 링크된 폴더면 첫 변경 전에 멈춥니다.

</details>
