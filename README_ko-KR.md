<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. litmuse status --card가 그린 start-work 경로의 모서리가 둥근 카드가 단계 지도, 작업 게이지, 스킬 알약, 레인과 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며 일곱 제품 이름 줄에서 LITMUSE가 켜지고, 아래에서는 셸 프롬프트에 그 명령이 놓여 있습니다." /></picture></p>

<h1 align="center">LitMuse</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitMuse는 Muse Code에 붙이는 추가 기능입니다. Muse가 "다 됐어요"라고 말하기 전에 자기 작업을 직접 확인하게 하고, 다음 세션이 이번에 멈춘 자리에서 시작하도록 기록을 남기게 합니다.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litmuse"><img src="https://img.shields.io/npm/v/@litfamily/litmuse?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litmuse/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litmuse?style=flat" alt="GitHub stars" /></a>
</p>

Muse에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 합니다. 그런데 다음 날 보니 테스트는 한 번도 돌지 않았습니다. 새 세션을 열면 프로젝트 설명을 처음부터 다시 해야 합니다.

LitMuse를 쓰면 같은 요청에 `lit`만 붙이면 됩니다. Muse는 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적어 두고, 실패하는 테스트를 추가해 통과시킨 뒤, 무엇을 확인했고 무엇은 확인하지 못했는지 알려 줍니다. 작업을 멈출 때 `lit handoff`라고 치면 Muse가 기록을 남깁니다. 다음 세션에서 `lit adhd`를 치면 그 기록을 읽고 어디서 이어 가면 되는지 알려 줍니다.

<p align="center"><a href="#lit-한-턴의-안쪽">동작 방식</a> &nbsp; <a href="#muse-앱에서도">Muse 앱</a> &nbsp; <a href="#설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#상태-카드">상태 카드</a> &nbsp; <a href="#자동-핸드오프">핸드오프</a> &nbsp; <a href="#안전">안전</a> &nbsp; <a href="./README.md">English</a></p>

## 두 가지 사용법

**간단하게.** 평소처럼 요청을 쓰고, 앞이나 끝에 `lit`을 붙입니다.

```text
src/dates.js의 날짜 파싱 버그 고쳐줘 lit
```

Muse가 목표를 정하고, 실패하는 테스트를 쓰고, 버그를 고치고, 결과를 확인한 뒤 무엇을 확인했는지 알려 줍니다. 웬만한 작업은 이것으로 충분합니다.

앞에 붙이든 끝에 붙이든 똑같이 동작합니다. `lit`이 맨 끝에 오면 그 앞의 말이 할 일이 되므로, `로그인 버튼 고쳐줘 lit`도 `lit 로그인 버튼 고쳐줘`처럼 "로그인 버튼 고쳐줘"를 목표로 삼아 목표 질문을 합니다. 실행 단어 두 개도 마찬가지입니다. `로그인 버튼 고쳐줘 lit-loop`는 lit-loop을, `--json 플래그 추가해줘 litwork`는 litwork를 앞에 붙였을 때와 똑같이 실행합니다.

**본격적으로.** 큰 작업은 한 단계씩 밟아 갑니다. 단계마다 남긴 파일을 다음 단계가 읽고, 필요 없는 단계는 건너뛰어도 됩니다.

| 단계 | 입력 | 하는 일 |
| --- | --- | --- |
| 1. 넓게 보기 | `lit brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 몇 개로 추립니다 |
| 2. 구체화 | `lit interview <아이디어>` | 목표가 분명해질 때까지 Muse가 질문합니다 |
| 3. 계획 | `lit crucible <접근법>` 또는 `lit plan <작업>` | crucible은 접근법의 약점부터 파고든 뒤 계획으로 넘기고, lit-plan은 `plans/<slug>.md`에 단계를 적고 승인을 묻습니다 |
| 4. 실행 | 계획에 `yes`, 또는 `/start-work` | 계획을 한 줄씩 테스트와 함께 진행합니다. 계획 없이 바로 하려면 `lit <작업>`이 lit-loop를 돌립니다 |
| 5. 검토 | `lit review` | 다섯 갈래로 검토하고 발견한 문제부터 알려 줍니다 |
| 6. 넘겨주기 | `lit handoff` | 만든 것, 확인한 방법, 남은 일을 파일로 남깁니다 |

설치는 한 줄입니다. 그다음 프로젝트에서 Muse를 여세요(처음 써 보는 전체 과정은 [빠른 시작](#빠른-시작)에 있습니다).

```bash
npx @litfamily/litmuse@latest install
```

## 길 고르기

| 하고 싶은 일 | 할 일 | 갈 곳 |
| --- | --- | --- |
| 바로 써 보기 | 설치하고 확인한 뒤 `lit plan` 입력 | [빠른 시작](#빠른-시작) |
| 설치기가 무엇을 쓰는지 알기 | 설치 네 단계 읽기 | [설치](#설치) |
| `lit` 프롬프트 하나가 하는 일 보기 | 경로 그림과 플랜트 그림 따라가기 | [lit 한 턴의 안쪽](#lit-한-턴의-안쪽) |
| 덱, 문서, 그림 만들기 | wjgoarxiv-skills에서 확장 설치 | [확장](#확장) |
| 지금 도는 일 보기 | 상태 카드 열기 | [상태 카드](#상태-카드) |
| 계획을 묻지 않고 돌리거나 다시 묻게 하기 | `config autonomy zero-touch` 또는 `ask`, 실행 되돌리기는 `restore` | [자리를 비운 사이 끝나는 실행](#자리를-비운-사이-끝나는-실행) |
| 설정 바꾸기 | `config`, 이어서 `config <키> <값>` | [설정과 명령](#설정과-명령) |
| LitMuse 업데이트나 제거 | 설치를 다시 실행하거나 uninstall | [업데이트와 제거](#업데이트와-제거) |
| 훅, 안전, 규칙 파일 블록 찾아보기 | 참고 자료 읽기 | [참고 자료](#참고-자료) |

## 빠른 시작

Node.js 20 이상과, 한 번 로그인해 둔 Muse Code가 필요합니다.

1. 아래 두 줄을 실행합니다. 설치기는 쓸 위치를 모두 먼저 보여 주고, 훅과 에이전트를 승인할지 한 번 묻습니다.
2. 모두 갖춰지면 `doctor`의 마지막 줄이 `LitMuse doctor: PASS`입니다.
3. 프로젝트에서 `muse`로 Muse를 엽니다. `/skills`로 LitMuse 스킬을, `/plugins`로 플러그인을 확인합니다.
4. 프롬프트를 `lit`으로 시작합니다. `lit`만 쓰면 작업에 맞는 스킬을 모두 챙긴 lit-loop가 돌고, 뒤에 붙는 낱말이 경로를 고릅니다: `lit plan`, `lit review`, `lit review plan`, `lit research`, `lit debug`, `lit handoff`, `lit adhd`, `lit humanize`.
5. 계획이 마음에 들면 `/start-work`로 한 줄씩 테스트와 함께 구현합니다. 계획이 테스트 명령을 적어 두면 승인 질문이 Muse 목표도 함께 권합니다: `Approve plan and start work? (yes / yes goal / no)`. `yes`는 작업만 시작하고, `yes goal`은 목표도 겁니다. 그 목표는 모든 행이 체크되고 그 명령이 0으로 끝나면 닫힙니다. `goal: native` 줄이 있는 계획은 `Approve plan, start work and set goal: /goal …? (yes / edit / no)`로, 테스트 명령이 없는 계획은 `Approve plan and start work? (yes / no)`로 묻습니다. 승인하기 전에 `review-plan plans/<slug>.md`를 치면 각 행을 누가 맡는지까지 포함해 계획을 읽기 전용으로 검토합니다. 끝내기 전에 `lit handoff`, 다음에는 `lit adhd`가 지금 할 일을 알려 줍니다.
   이렇게 시작한 실행은 복원 지점을 저장한 뒤 아무것도 묻지 않고 끝까지 갑니다. 하는 일과 다시 묻게 하는 방법(`config autonomy ask`)은 [자리를 비운 사이 끝나는 실행](#자리를-비운-사이-끝나는-실행)에 있습니다.
6. `lit` 뒤에 `+viz`, `+research` 같은 `+` 낱말을 붙이면(`lit +viz 결과 그려 줘`) 경로 옆에 도우미 스킬이 붙습니다. 일이 분명히 그걸 원할 때는 LitMuse가 알아서 붙이고, 경로 옆에 최대 여덟 개까지 붙습니다.

아무 폴더에서 실행합니다.

```bash
npx @litfamily/litmuse@latest install
npx @litfamily/litmuse@latest doctor
```

세 줄로 줄이면 계획 세션은 이렇게 흘러갑니다.

```text
입력      lit plan a tiny todo app
동작      lit-plan을 불러와 저장소를 읽고, 작업 순서와 확인 기준을 plans/todo-app.md에 씀
마무리    "Approve plan and start work? (yes / yes goal / no)"
```

턴은 이 질문에서 끝나고, `yes`(또는 `go`, `/start-work`)를 입력하면 구현이 시작됩니다.

Muse 안에는 카드를 그릴 자리가 없어서 LitMuse의 카드는 둘째 창에서 돕니다: `litmuse status --card --watch`. 아래 영상은 요청 하나가 카드를 지나가는 모습입니다. 경로가 켜지고, 계획과 목표가 개수를 보여 주고, 레인 두 개가 돌고, 계획 행이 하나씩 체크되며, 3/3이 되면 `DONE ✓`가 카드 윗줄에 놓입니다.

<p align="center"><img src="./docs/assets/readme/demo-ko.webp" width="960" alt="Muse Code 옆 창에서 `litmuse status --card --watch`를 돌리는 무음 반복 영상입니다. 프롬프트 &quot;lit add a --shout flag that prints the greeting in capitals, with a test&quot; 뒤에 카드는 lit-loop 활성, 계획 0/3, 목표 0/1, 실행 중인 lit-executor와 lit-verifier 두 레인, 하나씩 체크되는 계획 행을 보여 줍니다. 3/3이 되면 DONE ✓가 카드 윗줄에 놓이고, 15분 뒤 카드는 어두워진 노을 아래서 쉽니다." /></p>

<p align="center"><sub>카드는 LitMuse가 직접 만든 출력이고, 그 주변의 Muse 화면은 다시 그린 것입니다. 마지막 장면은 15분 뒤입니다.</sub></p>

헤드리스 실행도 같습니다: `muse exec --json "lit plan a tiny todo app" < /dev/null`.

## 만들 수 있는 것

LitMuse 혼자서는 슬라이드나 보고서를 만들지 않습니다. LitMuse가 바꾸는 것은 Muse Code가 일하는 동안 하는 일과, 돌아왔을 때
보게 되는 것입니다. 아래 그림은 모두 임시 프로젝트에서 LitMuse 자체 코드가 실제로 낸 출력입니다: 설치기, 훅, LIT 카드,
lit-adhd 수집기. 설치 그림 두 장은 실제 Muse 세션이 아니라 Muse를 흉내 내는 시험용 대역에 대고 찍었습니다. Muse는 훅 텍스트를
사용자에게 그리지 않으므로, 훅 그림은 각 훅이 모델에게 건네는 내용을 보여 주고 모델이 그것을 전달합니다.

### 설치하고 한 번 승인하기

`npx @litfamily/litmuse@latest install`은 질문을 하나 합니다. Muse는 플러그인 훅과 에이전트를 승인한 뒤에야 실행합니다. 예를 고르면
전부 한 번에 승인하고, 아니요를 고르면 나중에 쓸 명령을 출력합니다. 마지막 패널은 무엇을 어디에 썼는지 알려 줍니다.

<p align="center"><img src="./docs/assets/showcase/install-ask.webp" width="820" alt="설치 질문: LIT 1/2 알약 아래의 Approvals [y/N]. Muse는 플러그인 훅과 에이전트를 승인한 뒤에야 실행합니다. Yes는 21개(훅 10개, 에이전트 11개)를 지금 승인하고, No는 나중에 쓸 명령을 출력합니다. Yes와 No 버튼이 있고 No가 기본값입니다." /></p>

<p align="center"><img src="./docs/assets/showcase/install-done.webp" width="820" alt="설치의 마지막 패널: 접힌 네 단계(install steps, approvals, approved, rules file)와, Muse 플러그인, 번들, 플러그인 목록, Muse의 사본, Muse 설정, 첫 실행 안내, 영수증, 규칙 파일, 승인을 적은 패널, 그리고 다음 세 단계인 restart, start, check." /></p>

### 실행 지켜보기

둘째 창에서 `litmuse status --card --watch`를 돌리면 LIT 카드가 그려집니다. 단계 지도, 다음 행 이름이 붙은 작업 개수, 돌고 있는 레인,
쓰이는 스킬, 컨텍스트가 얼마나 찼는지와 브랜치를 픽셀 노을 아래에 보여 줍니다.

<p align="center"><img src="./docs/assets/showcase/card-work.webp" width="820" alt="start-work 중의 LIT 카드: task 2/4와 다음 행 3. Update the changelog, 실행 중인 lit-executor와 lit-verifier 두 레인, start-work 스킬 알약, main 브랜치와 계획 파일, 윗줄의 LIVE." /></p>

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/card-loop.webp" width="400" alt="lit-loop의 카드: task 1/2, 다음 행 2. Look at it, lit-loop과 litresearch 스킬, 윗줄의 LIVE." /><br /><b>lit-loop</b> · 첫 행 끝남</td><td width="50%" valign="top"><img src="./docs/assets/showcase/card-done.webp" width="400" alt="실행이 끝났을 때의 카드: 윗줄의 DONE, task 4/4, 모든 행 체크, 두 레인 모두 done." /><br /><b>start-work</b> · 모든 행 체크</td></tr>
</table>

### 돌려 두기

`yes`, `go`, `lit start plans/<name>.md`로 계획을 시작하면 실행이 사람 없이 계속 이어지고, 가는 길에 아무것도 묻지 않습니다. 첫 단계 전에 프로젝트의 복원 지점을 저장합니다. 되돌릴 수 없거나 내 컴퓨터 밖으로 나가는 단계, 예를 들어 버전 올리기, 태그, 배포, push는 건너뛰고, 끝 보고서가 그 목록을 알려 주므로 직접 실행할 수 있습니다. 나머지 로컬 단계는 모두 실행합니다. 실행이 잘못되면 `npx @litfamily/litmuse@latest restore <run id>`가 파일을 되돌려 놓습니다. 자세한 내용은 [자리를 비운 사이 끝나는 실행](#자리를-비운-사이-끝나는-실행)에 있습니다.

아래 두 번째 그림은 묻는 실행의 끝 목록으로, `npx @litfamily/litmuse@latest config autonomy ask`로 얻습니다. 이 실행은 그런 단계를 폴더와 함께 보관해 두고(묻지 않는 실행은 건너뜁니다), 할 수 있는 일을 다 하면 목록 하나와 그것을 매듭짓는 몇 마디가 나옵니다.

<p align="center"><img src="./docs/assets/showcase/activation-loop.webp" width="820" alt="lit loop make the CSV parser keep commas inside quoted fields 프롬프트에 대해 프롬프트 훅이 모델에게 건네는 내용: LIT IGNITED 줄, 다른 스킬을 불러오지 말고 직접 하라는 작은 작업 지시, 세션 원장 경로, 그리고 목표는 프로젝트에 이미 있는 검사로 RED 테스트 뒤에만 세울 수 있다는 안내." /></p>

<p align="center"><img src="./docs/assets/showcase/zero-touch-end.webp" width="820" alt="묻지 않는 실행의 끝 보고서: 계획 완료, 건너뛴 단계 넷(npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags)을 직접 실행할 수 있게 적은 목록, 그리고 실행 시작 때로 되돌리는 복원 명령." /></p>

<p align="center"><img src="./docs/assets/showcase/inbox.webp" width="820" alt="Stop 훅이 내는 실행 끝 목록: WAITING-ON-USER, 기다리는 행 하나, 최신 것부터 보류한 단계 넷(git push origin main --tags, npm publish --access public, git tag v0.3.1, npm version patch), 그리고 답 lit approve x, lit deny, lit clear, lit skip-row, lit pause." /></p>

<p align="center"><img src="./docs/assets/showcase/done.webp" width="820" alt="모든 행이 체크되고 node ok.mjs가 통과한 뒤의 Stop 훅: plans/2026-11-30-quoted-commas.md가 완료되었습니다." /></p>

### 쉬고 돌아와서

`litmuse rewind`(lit-adhd 수집기)는 Muse 세션과 계획, Git을 읽고 여섯 줄쯤으로 답합니다. 마지막으로 본 뒤 무엇이 바뀌었는지, 지금
할 일 하나, 그대로 입력할 말입니다. 기본은 한국어이고 `--lang en`이면 영어로 답하며, `--detail`은 세션별 브리프를 더합니다.
Muse가 긴 세션을 압축하기 전에 PreCompact 훅이 짧은 메모를 남기고, 다음 SessionStart가 그것을 돌려줍니다. 할 일은 정해진 규칙표가 증명할 수 있는 기록(체크된 계획 행, 끝난 실행, 커밋)만 보고 고릅니다.
그래서 끝났다고 말만 한 세션은 끝난 것으로 치지 않고, push는 언제나 내가 답할 질문으로 남습니다. `lit adhd 자세히`라고 하면 막대와
마일스톤, 잊지 말 것이 담긴 KPI 보드와 세션별 브리프가 열립니다.

<p align="center"><img src="./docs/assets/showcase/adhd-verdict-ko.webp" width="820" alt="litmuse rewind: 마지막 확인 이후 1개 끝남, 1개가 너를 기다림. 지금 할 일: payments-api에서 그 세션의 질문에 답하기. 입력: 없음 — payments-api에서 직접 답하기. 이유: 그 세션이 네 답을 기다림, 안 하면 계속 기다림. 읽음 2/2 세션." /></p>

<p align="center"><img src="./docs/assets/showcase/adhd-brief.webp" width="820" alt="litmuse rewind --detail: At a glance 보드, Ended 표가 있는 세션 브리프, 2/3에 있는 release-v2 계획의 로드맵 게이지, 박스로 둘러싼 권장 다음 단계." /></p>

<p align="center"><img src="./docs/assets/showcase/handoff.webp" width="820" alt="cat .litmuse/handoff/latest.md: start-work 경로, 3개 체크와 1개 열린 계획, 다음 열린 행, 최근 원장 줄이 담긴 LitMuse 압축 스냅샷." /></p>

이 모든 것은 LitMuse만으로 얻습니다. 슬라이드, Word 보고서, 그림, 다이어그램, 영상은 LitFamily 확장에서 옵니다.
[확장](#확장)을 보세요.

### 확장 팩으로 만든 것

아래 세 파일은 LitMuse 옆에 두는 확장 팩([wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills))에서 나왔습니다. 팩을 LitMuse 옆에 더하는 방법은 [확장](#확장)에 있습니다.

<table>
<tr><td width="33%" valign="top"><img src="./docs/assets/parity/lit-pptx-deck.png" width="300" alt="lit-pptx 상태 덱. KPI 행과 웨이브별 스위트 증가 막대 차트." /><br /><b>lit-pptx</b> · 덱</td><td width="33%" valign="top"><img src="./docs/assets/parity/lit-schematic-pid.png" width="300" alt="예시 값으로 그린 작업 예제임을 밝힌 lit-schematic 차아염소산나트륨 도징 스키드 P&amp;ID." /><br /><b>lit-schematic</b> · 도면</td><td width="33%" valign="top"><img src="./docs/assets/parity/lit-frontend-page.png" width="300" alt="frontend-ui-ux 갤러리 페이지. 어두운 원장과 형광 악센트, 렌더마다 플레이트 하나, 휴대전화·태블릿·데스크톱 너비에서 확인." /><br /><b>frontend-ui-ux</b> · 페이지</td></tr>
</table>

## 들어 있는 것

세션을 돌리고 모델을 고르는 것은 여전히 Muse이고, LitMuse는 그 둘레에 일하는 방식을 더해 직접 읽을 수 있는 평범한 파일로 남깁니다. 실제 프로젝트에서 Muse Code를 쓰면서, 끝났다는 말보다 먼저 확인한 증거와 지난번에 멈춘 자리에서 이어지는 세션을 원하는 사람에게 맞습니다. 테스트를 곁들인 기능, 리팩터, 조사 질문처럼 한 번에 끝나지 않는 일에서 가장 쓸모가 있고, 굳은 한국어와 영어 글도 다듬으며, [확장](#확장)을 더하면 발표 슬라이드와 Word 보고서도 만듭니다.

| 호스트 | lit이 더하는 것 |
| --- | --- |
| 한 줄을 받고 바로 일을 시작합니다 | 목표를 고정하고 떨어지는 테스트를 먼저 씁니다 |
| 긴 세션에서 컨텍스트가 찹니다 | 컴팩션 전에 인계를 쓰고 뒤에 다시 읽습니다 |
| 다음 세션은 빈자리에서 시작합니다 | `lit adhd`가 최근 세션을 모두 읽고 다음 일 하나를 가리킵니다 |
| 모델이 끝났다고 하면 끝납니다 | 계획에 맞춰 테스트와 실제 확인으로 검증합니다 |

**스킬 33개**는 필요할 때 불러오는 밀도 높은 Muse 스킬이며, 각 스킬에 필요한 참고 문서와 스크립트가 그 스킬 폴더 안에 함께 들어 있습니다. 카탈로그에는 짧은 설명만 올라가므로 개인 스킬이 많은 환경에서도 자리를 지킵니다. 여기에 LitFamily 확장이 된 스킬의 짧은 스텁 열 개가 더해집니다([확장](#확장) 참고).

| 분야 | 스킬 | 역할 |
| --- | --- | --- |
| 작업 고리 | lit-loop, litgoal, litwork | 목표 고정, 떨어지는 테스트 먼저, 기록 남기기 |
| 계획과 구현 | lit-plan, start-work, lit-code, debugging, refactor, lit-commit, lsp, lsp-setup | 계획서 작성, 행별 구현 |
| 아이디어 다지기 | lit-brainstorm, ultra-brainstorm, deep-interview, lit-crucible | 넓히기, 아주 넓히기, 묻기, 압박 테스트 |
| 검토와 정리 | review-work, comment-checker, lit-burnoff, lit-burnoff-file | 다시 보기, 잔재 지우기 |
| 조사 | litresearch, autoresearch, autoconference, wikify, lit-comprehend | 병렬 탐색, 근거 추적 |
| 팀 | lit-team | 이 세션이 나누고, 맡기고, 합치고, 확인 |
| 글 | lit-humanizer | 한국어와 영어 다듬기, 사실 유지 |
| 이어 가기 | lit-adhd, lit-handoff, lit-init, rules | 인계, 회고, 길잡이 |
| 도구 | structural-search, browser-drive | 코드 모양 검색, 살아 있는 페이지 |

스킬들은 내 컴퓨터에 이미 있는 프로그램을 씁니다: autoresearch에는 Python 3.10~3.14(더 새로운 `python3`는 건너뛰고 이 범위에서 가장 새로운 `python3.X`를 씀), browser-drive에는 Chrome 또는 Chromium, 그리고 ast-grep과 `lsp` 스킬이 부르는 언어 검사 도구. 빠진 것과 설치 명령은 `doctor`가 알려 주며, LitMuse가 전역으로 무언가를 설치하는 일은 없습니다.

| 구성 | 내용 |
| --- | --- |
| **명령 5개** | `/lit <경로> <작업>`, `/lit-korean <파일 또는 글>`, `/lit-status`, `/lit-hud`, `/review-plan <계획 파일>` |
| **훅 10개** | 경로 선택, 계획 제한, 기록, 인계, 실시간 카드([훅별 설명](./docs/reference_ko-KR.md#훅)) |
| **에이전트 11개** | `litmuse/<이름>`으로 띄움(아래 목록) |
| **모델** | `npx @litfamily/litmuse models`가 Muse 자체 카탈로그에서 읽음 |

에이전트는 lit-planner, lit-executor, lit-verifier, qa-runner, quality-reviewer, librarian-researcher, 그리고 한국어 글 에이전트 다섯이며, 리뷰어와 한국어 에이전트는 읽기와 검색 도구만 씁니다. `models`는 내 Muse가 제공하는 모델과 추론 단계를 보여 주므로, Meta가 나중에 추가하는 모델도 LitMuse 업데이트 없이 그대로 나타납니다.

## 설치

[빠른 시작](#빠른-시작)의 줄은 LitMuse를 user 범위로 설치하므로 모든 프로젝트에서 쓸 수 있습니다. `npm install -g @litfamily/litmuse`는 그 설치 줄만 출력하고 플러그인을 넣거나 Muse 설정을 쓰지 않습니다. Muse에는 플러그인 마켓이 없어서 이 설치기가 유일한 경로이고, 훅이 마켓 사본과 함께 두 번 실리지 않습니다. 아래 그림은 설치 한 번을 왼쪽부터 따라갑니다. 윗줄은 설치기가 하는 일이고, 그 밑은 단계마다 파일을 쓰는 곳입니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/diagrams/install-approve.ko.dark.png">
    <img src="./docs/assets/diagrams/install-approve.ko.light.png" width="900" alt="설치 네 단계와 단계마다 쓰는 곳. 1 미리 보기: npx로 실행하는 litmuse install이 쓸 곳을 모두 먼저 보여 주고, --dry-run이면 여기서 끝난다. 2 준비: Muse의 settings.json과 installed.json을 백업하고 번들을 ~/.local/share/litmuse/(bundle/, backups/, receipt.json)로 복사한다. 3 Muse에 설치: muse plugins validate와 muse plugins install --scope user를 실행하고 ~/.local/share/muse/plugins/installed.json에 기록되며, 스킬과 명령은 이때부터 동작한다. 4 승인: 훅 10개와 에이전트 11개를 한 번에 승인할지 묻고, 예라면 승인 상태가 ~/.config/muse/settings.json에 남고 아니요라면 muse plugins approve 줄을 출력한다. 아래 줄: 훅 명령마다 코드의 다이제스트를 담아 훅 코드가 바뀌면 다시 묻고, 에이전트 승인은 업데이트마다 다시 걸리며, 다이제스트와 다른 코드는 훅이 거부한다. 설치는 ~/.claude, ~/.codex, ~/.config/muse/skills/<id>/를 건드리지 않고 Muse 자격 증명 파일은 읽지도 않는다. ~/.config/muse/AGENTS.md에는 한 번 물어본 뒤 표시한 블록 안쪽만 쓰고, config agentFile off로 끈다.">
  </picture>
</p>

1. **미리 보기**는 쓸 위치를 모두 보여 주고 아무것도 쓰지 않습니다. `--dry-run`이면 여기서 끝납니다.
2. **준비**는 바꿀 Muse 파일을 백업하고, 플러그인을 LitMuse 폴더인 `~/.local/share/litmuse/bundle`에 복사합니다.
3. **Muse에 설치**는 `muse plugins install`을 user 범위로 실행하고, `muse` CLI가 Muse 플러그인 저장소에 플러그인을 기록합니다. 스킬과 명령은 이때부터 바로 동작합니다.
4. **승인**은 Muse가 사용자 승인 뒤에만 실행하는 21개(훅 10, 에이전트 11)를 다룹니다. 설치기는 한 번에 승인할지 딱 한 번 묻고, 예라고 답하면 그 답이 Muse 설정에 남습니다. 아니라고 답하거나 `--yes`로 실행하면 나중에 실행할 `muse plugins approve ...` 줄을 출력합니다.

그림의 맨 아래 줄은 업데이트 뒤에 다시 묻는 이유, 설치가 손대지 않는 곳, 동의를 받은 뒤에만 쓰는 파일 하나([규칙 파일 블록](./docs/reference_ko-KR.md#muse-자체-규칙-파일의-짧은-블록))를 정리했습니다. Muse는 플러그인이 업데이트될 때마다 에이전트 승인을, 훅 코드가 바뀐 때마다 그 훅의 승인을 다시 요구하므로, 업데이트 뒤에는 설치기가 그 부분만 한 번 더 묻고, 승인할 때까지 Muse는 기다리는 훅을 실행하지 않습니다. `doctor`에서는 아직 승인을 기다리는 항목이 `APPROVAL NEEDED`와 실행할 명령으로 표시됩니다.

`install`, `update`, `doctor`, `--help`는 맨 위에 신스웨이브 LIT 마크를 찍어서, 어느 도구가 말하는지 한눈에 보이게 합니다. 마크는 출력되는 터미널에 맞춰 그려집니다. truecolor나 256색 터미널에서는 컬러로, 색이 꺼져 있으면(`NO_COLOR`, `TERM=dumb`, 8색 터미널) 같은 그림이 색 없이 나옵니다. 출력이 파이프나 로그, 모델의 bash 도구로 가거나 창 폭이 24칸보다 좁으면 `LIT · muse code` 한 줄만 나옵니다. `doctor --json`에는 마크가 없습니다.

40칸 12줄 이상인 터미널 창에서는 설치 계획, 질문, 진행 상황, 마지막 요약이 카드로 나옵니다. 질문 카드는 몇 번째 질문인지(`LIT 1/2`) 알려 주고, 예라고 하면 무엇을 하고 아니요라고 하면 무엇을 그대로 두는지 한 문장으로 말하며, 기본값을 표시합니다. `y`나 `n`을 누르면 바로 답이 되고, 화살표 키나 `Tab`으로 옮긴 뒤 Enter를 눌러도 됩니다. 승인 질문에서 `l`을 누르면 답하기 전에 훅과 에이전트를 모두 볼 수 있습니다. Esc는 아무 답도 하지 않고, Ctrl+C는 설치를 멈춥니다. `NO_COLOR`를 설정하면 색 없는 카드가, UTF-8이 아닌 로캘에서는 ASCII 카드가 나옵니다. `--yes`, `--dry-run`, `TERM=dumb`, `LITMUSE_AGENT_FILE`을 쓰거나 파이프, CI에서 실행하면 같은 내용이 일반 텍스트로 나옵니다.

<details>
<summary>설치 옵션</summary>

- **`--dry-run`**: 미리 보기만 하고 아무것도 쓰지 않습니다.
- **`--yes`**: 에이전트나 CI 셸에서 질문 없이 설치합니다. 터미널이 없는 셸은 이 옵션이 없으면 미리 보기만 합니다. 규칙 파일 블록은 들어가고(`--no-agent-file`이면 그 실행에서만 빠지고, `config agentFile off`면 계속 빠짐), 승인은 사용자 몫으로 남아 명령만 출력됩니다.
- **`--approve`**: 질문 없이 승인까지 진행하는 스크립트용입니다.
- **`--scope project`**: 한 프로젝트에만 설치합니다.
- **`--round`**: 아이콘 글꼴이 없을 때 둥근 끝이 들어 있는 글꼴을 추가합니다([둥근 끝](#둥근-끝)).
- **`--glyphs auto|round|square`**: 원하는 끝 모양을 저장합니다. 나중에 그냥 설치해도 선택이 유지됩니다.
- **`--agent`**: 코딩 에이전트용 설치 안내만 출력하고 끝납니다.

설치기가 모르는 옵션이 있으면 아무것도 쓰지 않고 종료 코드 2로 끝납니다.

</details>

<details>
<summary>코딩 에이전트에게 설치 맡기기</summary>

아무 폴더에서 연 코딩 에이전트에 아래를 붙여 넣으세요.

```text
Meta Muse Code용 LitFamily 플러그인인 LitMuse를 설치해 줘. "npx --yes @litfamily/litmuse@latest install --agent"를 실행하면 같은 단계가 나와.
공식 npm 패키지 @litfamily/litmuse만 쓰고 다른 출처는 더하지 마. 훅 승인, 신뢰, 로그인은 나 대신 하지 마.
1. Node.js 20 이상과 muse가 PATH에 있는지 확인해 (muse --version).
2. 미리 보기: npx --yes @litfamily/litmuse@latest install --dry-run --round
   무엇이 바뀌는지 보여 줘.
3. 기본값과 함께 나에게 물어봐.
   - 모두 기본값으로 할까? (예)
   - Muse 사용자 규칙 파일에 짧은 LitFamily 블록을 넣을까? (예, 넣지 않으려면 아래의 모든 install, update 명령에 --no-agent-file 추가, 한 번의 실행에만 적용돼)
   - LitMuse 훅과 에이전트를 승인할까? (아니요, muse plugins approve 명령은 내가 직접 실행해)
   - LitFamily 확장(덱, 문서, 그림 등)을 지금 설치할까? (아니요; 설치기는 터미널 앞의 사람에게만 묻고 --yes는 답이 아닙니다. 나중에 "extensions install --all"로 추가하며, 그때 y/N을 묻습니다)
   - 모든 프로젝트에 설치할까? (예, 지금 프로젝트에만 하려면 --scope project 추가)
   - 상태 카드의 끝은 둥글게 할까, 네모로 할까? (auto, 정하려면 --glyphs round 또는 --glyphs square 추가)
   아이콘 글꼴도 알려 줘: --round는 아이콘 글꼴이 없을 때만 SymbolsNerdFontMono-Regular.ttf와 라이선스 파일을 macOS는 ~/Library/Fonts, Linux는 ${XDG_DATA_HOME:-~/.local/share}/fonts 에 추가해. Windows에서는 추가하지 않아.
   내가 보게 될 화면도 알려 줘: 상태 카드야. 옵션 없이 쓸 수 있고, 내 터미널에서 npx --yes @litfamily/litmuse@latest status --card 를 실행하면 돼.
4. 내가 좋다고 하면 설치: npx --yes @litfamily/litmuse@latest install --yes --round
   나중에 업데이트: npx --yes @litfamily/litmuse@latest update --yes --round
5. 확인: 설치 출력에 ROUND_ENDS: 로 시작하는 줄이 있어야 해. 그다음 npx --yes @litfamily/litmuse@latest doctor 를 실행해.
   "LitMuse doctor: PASS"면 통과야. 내가 승인하기 전에는 "approvals needed"와 종료 코드 1이 정상이야. FAIL로 시작하는 줄이 있으면 실패한 단계니까 그 줄을 보여 주고 멈춰.
6. 상태 카드를 볼 터미널에서 이것을 보여 주고 양쪽 끝이 둥근지 물어봐:  LIT 
   둥글면: npx --yes @litfamily/litmuse@latest install --yes --glyphs round
   네모 상자나 물음표면: npx --yes @litfamily/litmuse@latest install --yes --glyphs square
   둥근 끝을 쓰려면 내가 터미널 글꼴을 전체 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를 대체 글꼴로 추가할게 (iTerm2는 Non-ASCII Font, VS Code는 terminal.integrated.fontFamily, kitty는 symbol_map). Terminal.app에는 대체 글꼴 설정이 없어서 글꼴 자체를 전체 Nerd Font로 바꿔야 해.
   SSH나 휴대폰이거나 답이 없으면 그대로 둬. 되돌리기: npx --yes @litfamily/litmuse@latest install --yes --glyphs auto
7. "Written:" 목록, 거부한 것, 출력된 muse plugins approve 명령을 보여 줘. 그 명령을 실행하고, Muse를 끄고 다시 시작하고, 로그인하고, 폴더나 Git 저장소를 신뢰하는 일은 나만 해.
```

</details>

## 기능

### 상태 카드

Muse의 `/hud`는 켜고 끄는 고정 항목 목록이라서 플러그인 글은 올릴 수 없습니다. 그래서 LitMuse는 경로, 계획 진행, 지금 돌고 있는 자식 에이전트를 담은 자체 실시간 기록을 두고, `/lit-status`와 `litmuse status --card`로 보여 줍니다. 카드 주변 터미널 모양의 추천 `/hud`와 테마 프리셋은 [docs/hud-preset.md](./docs/hud-preset.md)에 있습니다.

어두운 터미널이 64칸 이상이고 256색 또는 truecolor이면 카드에 테두리가 생깁니다(256색에서는 같은 카드를 가장 가까운 팔레트 색으로 그립니다). 기본 프로필이 밝고 256색뿐인 macOS Terminal.app에서는 `COLORFGBG`가 어두운 배경이라고 알리거나 `LITMUSE_CARD=framed`를 주지 않는 한 글로만 된 카드가 나오고, `LITMUSE_CARD=plain`은 어디서나 테두리를 끕니다. `litmuse status`는 `card:` 한 줄로 어떤 카드가 왜 나오는지 알려 줍니다. 위쪽 테두리 왼쪽에는 워크플로 이름, 오른쪽에는 상태(`RED ●`, `YOUR TURN ●`, `DONE ✓`, `idle`)가 있습니다. 그 아래로 단계가 이어지고 지금 단계는 알약으로 보이며, 다음 줄에 계획이나 목표의 게이지와 다음 행, 방금 끝난 도구가 나옵니다. 아직 돌고 있는 셸 명령은 시간과 함께 따로 한 줄을 받고(안에 든 비밀 값은 가립니다), 실행이 내 답을 기다리면 `‖ waiting on you`가 뜹니다. 스레드와 자식 에이전트는 한 줄씩 게이지나 시간을 달고, 그 밑에 쓰기로 한 스킬이 있습니다. 아래쪽 테두리에는 1퍼센트마다 움직이는 게이지로 컨텍스트가 찬 정도, git 브랜치, 계획 파일, 실행 시간이 적힙니다. 기록이 없는 항목은 나오지 않습니다. 다른 터미널에서는 글로만 된 카드가 나옵니다. 워크플로와 실행 시간, 체크한 행과 전체 행과 다음 행, 레인을 적습니다.

쉴 때 카드는 활성 경로가 없다고 알립니다.

<p align="center"><img src="./docs/assets/card/idle.webp" width="960" alt="실행 중인 경로가 없을 때의 litmuse status --card 테두리 카드. 어두운 색으로 LIT, ready, READY, 게이지가 달린 task 0/2, 다음 행 1. Add the shout flag, 아래 테두리의 main 브랜치와 계획 파일, 어두운 반쯤 잠긴 해가 보입니다." /></p>

계획이 돌 때 카드는 경로와 계획 파일, 다음 행을 보여 줍니다.

<p align="center"><img src="./docs/assets/card/working.webp" width="960" alt="lit-plan이 실행 중일 때의 litmuse status --card 테두리 카드. 위 테두리에 PLAN, 단계 줄에는 plan이 알약으로 있고, 게이지가 달린 task 0/2, 다음 행 1. Add the shout flag, 실행 중인 lit-plan 스레드, lit-plan 스킬 칩, 밝은 노을이 보입니다." /></p>

행에 체크하면 개수와 다음 행 표시가 바뀝니다.

<p align="center"><img src="./docs/assets/card/after.webp" width="960" alt="1번 행을 체크한 뒤의 같은 카드. task 1/2 게이지가 반쯤 차고 다음 행은 2. Write the tests입니다." /></p>

터미널에서 `litmuse status --card`를 실행하면 카드 위에 마크도 붙습니다. 테두리 카드에서는 반쯤 잠긴 해와 그 위의 별, 해에서 퍼지는 바다가 글이 없는 칸을 채우고, 자리가 없으면 카드가 한두 줄 늘어납니다. 해는 활성 경로가 없으면 어둡고, 카드가 사용자를 기다리면 호박색, `lit-adhd` 때는 무지개색입니다. 터미널이나 설치된 아이콘 글꼴이 둥근 끝을 그릴 수 있으면 알약과 게이지가 모두 둥글고, 아니면 모두 네모입니다. 고르는 방법은 [둥근 끝](#둥근-끝)에 있습니다. `/lit-status`가 모델의 bash 도구로 카드를 돌릴 때나 색이 꺼져 있을 때는 원래의 `LIT ·` 머리줄이 그대로 남고, `--json`은 기록만 출력합니다.

카드를 작업 옆에 계속 띄워 두려면 `--watch`를 붙입니다. 카드가 터미널을 차지하고, Muse 세션이 일하는 동안 바다가 흐르고 별이 반짝이고 해와 알약 위로 빛이 지나갑니다. 세션이 멈추거나 15분 동안 아무 일이 없으면 그림은 멈추고 글과 시간만 갱신됩니다. `q`나 Ctrl+C를 누르면 터미널이 원래대로 돌아옵니다.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/card/watch-still.webp" /><img src="./docs/assets/card/watch.webp" width="960" alt="lit-plan이 실행 중일 때 움직이는 litmuse status --card --watch 테두리 카드. 분홍에서 보라, 하늘색으로 이어지는 네온 테두리 안에서 plan 알약과 스킬 칩 위로 빛이 지나가고, 반쯤 잠긴 해에서 바다가 흐르며 별이 반짝입니다." /></picture></p>

Muse는 자기 화면 안에 플러그인 글을 그리지 않으므로, 이 카드는 다른 창이나 분할 창에 연 셸에서 실행합니다. `LITMUSE_MOTION=off`면 장면은 그대로 두고 움직임만 멈춥니다. `NO_COLOR`, 색이 적은 터미널, 밝은 배경, 64칸 미만에서는 계속 갱신되는 일반 카드를 보여 줍니다.

카드는 실행이 무엇을 기다리는지와 한 턴에 얼마나 들었는지도 알려 줍니다. 위쪽에는 모델과 추론 강도, 창 크기, 마지막 프롬프트가 한 줄로 잘려 나옵니다. 아래쪽 테두리에는 `turn +<tokens> · cache <n>%`가 더해지고(공급자가 캐시 정보를 주지 않으면 캐시 비율은 빠집니다), 자동 핸드오프가 켜져 있는 동안은 `handoff@60%`도 나옵니다. 보관된 단계가 있는 실행은 `<n> parked`를 보여 줍니다. 열린 줄이 모두 막혀 있으면 보관된 단계가 내 승인으로 실행될 수 있는 동안 `paused · approval needed`를, 내가 없이는 아무것도 못 하면 `paused · waiting on you`와 `YOUR TURN`이 적힌 윗줄을 보여 줍니다. 10분 동안 조용한 도우미는 호박색으로 바뀌며 `quiet for 12m`과 `wake it?`가 붙습니다. `litmuse invite @id` 뒤에는 `★ club`이 달린 금색 클럽 모양이 됩니다. Muse는 5시간 한도와 주간 한도를 어떤 파일에도 남기지 않으므로 카드에 그 둘은 없습니다.

설정은 재시작 없이 카드를 바꿉니다. `config look`, `motion`, `accent`, `appearance`, `band`는 모양과 작업 사이에 카드를 보일지를 정하고, `config notify finish`는 LIT 작업이 끝나거나 3분 이상 걸린 턴이 끝날 때 터미널 알림을 한 번 보내며, `config parkPing`은 보관된 단계마다 한 번 보냅니다. `litmuse evidence`는 카드 뒤의 목표 기준, 도우미 레인, 게이트 결과를 세 구역의 평범한 글로 출력합니다.


#### 둥근 끝

둥근 끝은 아이콘 글꼴 글자 두 개라서, 직접 그려 주는 터미널이나 그 글자가 있는 글꼴이 필요합니다. `npx --yes @litfamily/litmuse@latest install --yes --round`는 아이콘 글꼴이 없을 때 기호 전용 Nerd Font(`SymbolsNerdFontMono-Regular.ttf`와 라이선스)를 사용자 글꼴 폴더에 추가합니다. macOS는 `~/Library/Fonts`, Linux는 `${XDG_DATA_HOME:-~/.local/share}/fonts`입니다. 글꼴이 설치됐다고 터미널이 그 글꼴을 쓰는 것은 아닙니다. 터미널 글꼴을 전체 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를 대체 글꼴로 추가하세요(iTerm2는 Non-ASCII Font, VS Code는 `terminal.integrated.fontFamily`, kitty는 `symbol_map`). Terminal.app에는 대체 글꼴 설정이 없어 글꼴 자체를 전체 Nerd Font로 바꿔야 합니다.

`install`, `update`, `doctor`는 `ROUND_ENDS:` 한 줄로 끝납니다. `shown`은 `--glyphs round`로 둥근 끝을 확인한 상태, `ready`는 터미널이 직접 그리는 상태, `check`는 아이콘 글꼴이 있어서 눈으로 확인할 차례인 상태이고, `square`에는 이유와 해결 방법 하나가 붙습니다. `--glyphs round`는 SSH에서도 유지되고, 네모 상자가 보이면 `--glyphs square`, 되돌리려면 `--glyphs auto`를 씁니다. `LITMUSE_GLYPHS`(`auto`, `round`, `square`)는 그 실행에서 가장 먼저 적용됩니다.

카드는 프로젝트 밖에 있는 `~/.local/state/litmuse/` 아래 훅 기록을 읽습니다. 다른 세션을 어떻게 보여 주는지는 [참고 자료](./docs/reference_ko-KR.md#카드-뒤의-실시간-기록)에 있습니다.

### 자동 핸드오프

긴 세션은 모델 컨텍스트를 채우고, Muse가 컴팩션하면 요약에서 세부 사항이 떨어져 나갑니다. 그래서 컴팩션 전에 PreCompact 훅이 인계 파일을 쓰고, 컴팩션 뒤에 SessionStart가 새 파일을 대화로 다시 읽어들입니다. 멈추기 전에 `lit handoff`, 돌아오면 `lit adhd recap`을 쓰면 되고, 패킷에는 만든 것, 확인한 방법, 남은 일이 들어갑니다.

Muse가 스스로 컴팩션하기 전에 메모를 받으려면 `lit-handoff auto on 60`을 입력합니다(1에서 99 사이의 아무 퍼센트, `off`와 `status`도 됩니다). 그러면 LitMuse가 Muse의 세션 로그에서 Muse 자신이 추정한 컨텍스트 사용량을 읽고, 세션이 처음 그 퍼센트에 닿을 때 인계 메모를 저장한 뒤 메모를 한 번 요청합니다. Muse에서는 어떤 훅도 컴팩션을 시작할 수 없어서, 메모 끝에 `/compact`를 입력하라는 안내가 붙습니다. 세션이 쉬는 동안 컴팩션되면 다음 메시지를 입력할 때 이어 가며, `litmuse doctor`에도 그렇게 나옵니다. 셸에서는 `litmuse config autoHandoff 60`이 같은 일을 합니다.

훅은 기록 한 줄로 답합니다.

<p align="center"><img src="./docs/assets/handoff/saved.webp" width="960" alt="muse plugins hook test로 PreCompact 훅을 실행한 터미널 카드. 상태 completed, 종료 코드 0, 시스템 메시지 LitMuse saved .litmuse/handoff/latest.md." /></p>

스냅샷에는 실행 계기, 세션, 경로, 열린 행이 있는 계획, 최근 기록 줄이 들어갑니다.

<p align="center"><img src="./docs/assets/handoff/latest.webp" width="960" alt="cat .litmuse/handoff/latest.md 터미널 카드. LitMuse 압축 스냅샷으로 trigger manual, 세션 readme-demo-01, lit-plan 경로, 0개 체크와 2개 열린 행의 plans/todo-app.md 계획, 다음 열린 행, read_file과 write_file의 최근 기록 두 줄을 보여 줍니다." /></p>

### 설정과 명령

옵션은 모두 명령 하나에 모여 있습니다. `npx @litfamily/litmuse@latest config`는 키마다 지금 값과 고를 수 있는 값을 보여 주고 아무것도 쓰지 않습니다. `config <키> <값>`은 하나를 바꾸고 `KEY: value`를 출력하며, 키나 값이 틀리면 64로 끝나고 아무것도 바꾸지 않습니다.

| 키 | 값 | 바뀌는 것 |
| --- | --- | --- |
| `autonomy` | `zero-touch`, `ask` | 다음 start-work 실행: 묻지 않고 끝까지 갈지, 가드가 검사할 수 없는 것을 보관할지([두 가지 실행](#자리를-비운-사이-끝나는-실행)) |
| `agentFile` | `on`, `off` | Muse 규칙 파일의 블록, 바로 |
| `look`, `motion`, `glyphs`, `accent`, `appearance`, `band` | `config`로 확인 | 상태 카드의 모양과 작업 사이에 보일지 여부 |
| `notify`, `parkPing` | `off`/`finish`/`finish+sound`, `on`/`osc777`/`off` | 지켜보는 카드가 일이 끝난 것을 볼 때 터미널 알림 한 번, 보관된 단계마다 한 번 |
| `receiptGate`, `verifyNudge` | `off`/`shadow`/`enforce`, `on`/`off` | 통과한 검사 없이 코드 편집 뒤 턴이 끝날 때 알림이나 붙잡기 |
| `autoHandoff` | `off`, `1`-`99` | 이 프로젝트의 핸드오프 퍼센트, `lit-handoff auto`와 같습니다 |
| `permissionMode` | `safe`, `balanced`, `yolo` | Muse에는 아무것도 쓰지 않고, 고른 값을 저장해 맞는 Muse 플래그를 알려 줍니다 |
| `style`, `mark`, `club` | `config`로 확인 | 답 스타일, 확장이 만든 파일의 표시, 카드의 클럽 모양 |

업데이트하면 Muse가 바뀐 훅의 승인을 다시 물으므로 LitMuse는 스스로 업데이트하지 않고(`autoUpdate`), Muse는 커밋에 공동 저자 줄을 넣지 않습니다(`attribution`). `config`는 두 키를 호스트의 한계로 보여 줍니다.

다른 명령은 모두 `litmuse --help`와 [참고 자료](./docs/reference_ko-KR.md#명령과-설정)에 있습니다.

- `restore <run id> [--exact]`는 묻지 않는 실행이 시작될 때의 모습으로 프로젝트를 되돌립니다.
- `why "<프롬프트>"`는 그 프롬프트가 가는 경로와 스킬 계획을 보여 주고 아무것도 쓰지 않습니다.
- `prune`(또는 `lit prune`)은 이 프로젝트에서 Muse가 세션마다 읽는 것을 토큰 어림값과 함께 보고하며, 읽기만 합니다.
- `sessions`는 이 프로젝트의 살아 있는 세션을, `evidence`는 목표 기준, 도우미 레인, 게이트 결과를 보여 줍니다.
- `invite @id`는 초대한 사람을 이 컴퓨터에만 기록하고 카드에 금색 클럽 모양을 입힙니다.
- `public-read <https url>`은 인용할 공개 페이지 하나를 읽고, 로그인 벽이나 챌린지에서는 멈춥니다.
- `agent-file project`는 저장소의 AGENTS.md에 짧은 LitFamily 블록을 넣고, `workflow-check`와 `workflow-stage`는 워크플로 단계를 알리고 정하며, `path`와 `run -- <muse 인자>`는 설치 뒤에 Muse를 찾고 시작합니다.

### Muse 앱에서도

Meta의 Muse 제품은 두 가지입니다. 이 README가 다루는 Muse Code는 터미널에서 쓰는 에이전트이고, Muse 앱은 채팅 창과 사이드챗, 노트, 할 일을 갖춘 데스크톱 에이전트입니다. 사이드챗 한 화면이 lit 스킬이 앱에서 불리고 점화 표시가 터미널과 같다는 것을 보여 줍니다. LitMuse에는 별도의 앱판이 없고 패키지 하나만 냅니다. 앱에 닿은 것으로 확인된 것은 스킬이라서 `/lit-brainstorm`처럼 이름을 부른 스킬은 앱에서도 불립니다. 훅이 하는 일은 모두 앱에서 확인하지 않았고 터미널의 몫입니다. `lit` 경로와 스킬 계획, 복원 지점이 있는 실행 가드, 계획 제한, 인계 메모, 상태 기록입니다. 앱에는 LitMuse 옵션 편집기가 없으므로 터미널에서 `litmuse config`로 바꿉니다.

아래 화면은 Muse 앱에서 새로 연 사이드챗 하나로, 터미널에서 쓰는 작은 오픈소스 메모 도구의 이름 후보를 `/lit-brainstorm`에 물었습니다. 답은 `🔥 LIT IGNITED · lit-brainstorm 🔥`로 시작하고, 점수를 매기기 전에 가중치 기준부터 정합니다. 이미 쓰이는 이름(`jot`, `memo`, `mnemo`, `scratch`, `margin`)을 먼저 걸러 낸 뒤 상위 10개 점수표를 보여 줍니다.

<p align="center"><img src="./docs/assets/muse-app/lit-brainstorm.webp" width="420" alt="Muse 데스크톱 앱의 사이드챗 하나. 제목은 터미널 메모 도구 이름 추천. 사용자 프롬프트는 /lit-brainstorm 뒤에 작은 오픈소스 터미널 메모 도구의 이름 후보와 점수를 묻는 한국어 요청. 답은 🔥 LIT IGNITED · lit-brainstorm 🔥로 시작해, 후보 32개를 뽑고 이미 쓰이는 이름을 먼저 걸렀다고 말하고, 100점 환산 가중치 기준과 탈락한 jot, memo, mnemo, scratch, margin을 적은 뒤, termemo 87%, jotlet 80%, memlet 80%가 앞선 상위 10개 점수표를 보여 준다." /></p>

### 확장

LitMuse의 핵심은 그 자체로 완성되어 있고 혼자서도 돌아갑니다. 계획, 구현, 검토, 조사, 인계를 비롯해 스킬 표에 있는 일에는 다른 것이 필요 없습니다. 파일을 만드는 스킬 열 개(덱, 문서, 시트, 그림, 디자인, 영상 커버)는 확장 선반인 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 있는 LitFamily 확장이며, 쓰는 것을 LitMuse 옆에 함께 설치하면 LitFamily를 온전히 누릴 수 있습니다. 터미널에서 `install`과 `update`는 끝에 y/N 한 번으로 열 개를 설치할지 묻고(아니요는 기억하므로 다음 업데이트에서는 묻지 않습니다), 터미널이 없으면 한 줄만 보여 주며, 그런 실행 뒤 첫 Muse 세션에서 한 번 더 알려 줍니다.

그림 왼쪽의 핵심은 LitMuse와 함께 설치되고, 오른쪽 스텁 열 개는 id와 `lit` 경로를 그대로 지키면서 저마다 확장 선반에 있는 Muse판을 가리킵니다. 그 아래 줄은 설치 한 번을 네 단계로 보여 줍니다. Muse가 읽는 폴더에서 같은 이름을 살피고, 이미 있는 폴더를 옆으로 옮기고, Muse판을 Muse 사용자 스킬로 복사하면, Muse가 잠금 파일에 기록합니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/diagrams/core-extensions.ko.dark.png">
    <img src="./docs/assets/diagrams/core-extensions.ko.light.png" width="900" alt="LitMuse 플러그인의 plugin.json에는 스킬 43개가 있다. 혼자서 완성인 핵심 33개가 작업 고리, 아이디어 다지기, 팀, 글, 계획과 구현, 도구, 검토와 정리, 조사, 이어 가기의 아홉 분야로 나뉜다. 옆의 스텁 열 개는 여섯 묶음(decks lit-pptx, documents lit-docx, sheets lit-xlsx, figures lit-diagram-drawer·lit-schematic·lit-scientific-visualization, design frontend-ui-ux·visual-qa, video-covers lit-typographic-motion·readme-studio)로 묶여 wjgoarxiv-skills를 가리키고, Muse판은 variants/litmuse/<id>/에 있다. 설치는 네 단계다. Muse가 읽는 폴더에서 같은 이름을 살펴 있으면 멈추고, 이미 있는 폴더를 통째로 extension-backups/<stamp>/로 옮기고, muse skills install <clone>/variants/litmuse/<id> --scope user가 Muse판을 ~/.config/muse/skills/<id>/로 복사하면, Muse가 skills/.muse/lock.json에 원본과 시각, 파일 해시를 기록한다. npx @litfamily/litmuse extensions(list, check, install, update, remove, prune-backups)가 이 단계를 대신 실행하고 --yes 전에는 계획만 보여 준다. LitMuse 설치·업데이트는 이 사본을 건드리지 않는다. lit 경로가 스텁에 닿으면 설치한 사본을 불러오고, 없으면 스텁이 설치 줄을 보여 준다.">
  </picture>
</p>

스텁마다 id와 `lit` 경로, 카탈로그 항목은 그대로이고, 스텁은 설치한 사본으로 넘기거나 설치 방법을 알려 줍니다. 대신 만든 결과물을 내놓는 일은 없습니다.

| 묶음 | 스킬 |
| --- | --- |
| `decks` | lit-pptx |
| `documents` | lit-docx |
| `sheets` | lit-xlsx |
| `figures` | lit-diagram-drawer, lit-schematic, lit-scientific-visualization |
| `design` | frontend-ui-ux, visual-qa |
| `video-covers` | lit-typographic-motion, readme-studio |

**확장 하나 설치하기.** 선반을 한 번 클론한 뒤, 확장을 하나씩 Muse 사용자 스킬로 설치합니다. wjgoarxiv-skills가 스킬마다 따로 두는 Muse판을 설치하면 되고, 단계는 직접 쳐도 되고 `extensions install`에 맡겨도 됩니다(아래).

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

**LitMuse에게 맡기기.** `npx @litfamily/litmuse extensions install <skill>`은 같은 단계를 실행하고, 영수증은 계속 Muse의 잠금 파일입니다. 무언가를 쓰는 명령은 모두 계획부터 보여 줍니다. 터미널에서는 그다음 `Install now? [y/N]`(update와 remove는 `Update now?`, `Remove now?`, Enter는 아니요)을 묻고, 예라고 답하면 두 번째 명령 없이 끝까지 진행합니다. `--yes`는 질문을 건너뜁니다. `--dry-run`, `--json`, CI, 터미널이 없는 실행은 묻지 않고 `--yes` 없이는 아무것도 바꾸지 않습니다. `install`이나 `update`에 붙인 제품 자체의 `--yes`는 확장 묶음 질문에 대한 답이 아니며, 그 질문은 사람에게만 합니다. Muse 세션에서 요청에 설치되지 않은 확장이 필요하면 스텁이 y/N 질문을 한 번 하고, 예라고 답하면 직접 설치한 뒤 이어서 진행합니다. 아니요는 그 세션에서 다시 묻지 않습니다.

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

## lit 한 턴의 안쪽

`lit`으로 시작하는 프롬프트는 네 단계를 거치고, 단계마다 나중에 열어 볼 수 있는 흔적을 남깁니다. 아래 줄은 이 모든 것이 어디에 남는지 보여 줍니다. 넷 중 셋은 프로젝트 안에 있고, 경로 상태만 홈 폴더에 있어서 계획 턴의 도구가 거기까지 닿지 못합니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/diagrams/lit-route.ko.dark.png">
    <img src="./docs/assets/diagrams/lit-route.ko.light.png" width="900" alt="Muse Code에서 lit 한 턴이 거치는 네 단계. 1 lit plan 또는 /lit review를 입력한다. 2 UserPromptSubmit 훅이 다음 단어로 경로를 고르고 답의 첫 줄은 LIT IGNITED다. 3 plugin:litmuse:<경로> 스킬이 일하고, 자식 에이전트는 litmuse/<agent>로 돌며, PreToolUse가 계획 턴의 쓰기를 plans/로 묶는다. 4 review-work와 litmuse/lit-verifier가 판정하고, 위쪽의 Stop 훅은 열린 계획 행이 있으면 턴을 이어 간다. 아래 줄은 단계마다 남는 파일이다. SessionStart가 다시 읽는 .litmuse/handoff/latest.md, 홈 폴더의 ~/.local/state/litmuse/ 경로 상태, PostToolUse가 덧붙이는 plans/<slug>.md와 .litmuse/ledger/*.jsonl, 그리고 .litmuse/evidence/<slug>/.">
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
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./docs/assets/schematic/lit-plant.ko.dark.png">
    <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/schematic/lit-plant.ko.light.png">
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/schematic/lit-plant-loop.ko.dark.webp">
    <img src="./docs/assets/schematic/lit-plant-loop.ko.light.webp" width="900" alt="Muse Code 세션 하나 안에서 lit 한 턴을 그린 공정 흐름도. 선을 따라 흐름이 움직인다. 왼쪽으로 들어온 lit <작업> 프롬프트를 UserPromptSubmit이 나눠, lit plan은 계획 유닛(lit-plan, PreToolUse: 쓰기는 plans/ 안에서만)으로, 그냥 lit은 작업 유닛(start-work)으로 보낸다. 계획 파일은 작업 유닛으로 흘러든다. 작업 유닛의 출구 밸브는 'Stop: 열린 행이 있으면 잡아 둠'이라고 적힌 레벨 조절계가 잡고 있다. 초안은 review-work와 lit-verifier 분석계를 지나고, 전환 밸브가 확인한 결과를 '증거와 함께 완료'와 '증거'로 내보내거나 재작업으로 되돌린다. 아래에서는 훅 신호가 원장 탱크를 채우고, 인계 메모 탱크는 SessionStart가 다시 읽는 다음 세션으로 이어진다. 스트림 표는 스트림마다 남는 곳을 적었다. plans/<slug>.md, .litmuse/evidence/, .litmuse/ledger/, .litmuse/handoff/.">
  </picture>
</p>

<details>
<summary>플랜트 그림 읽기</summary>

작업 유닛에서 나가는 흐름은 밸브 하나를 지나는데, 계획 행이 남아 있으면 Stop 훅이 이 밸브를 잠가 둡니다. 밸브를 지난 작업은 리뷰 분석계를 거치고, 리뷰에서 걸린 작업은 다시 만들러 돌아갑니다. 아래쪽에서는 훅이 탱크 두 개를 채웁니다. 하나는 도구 기록을 모으는 원장이고, 다른 하나는 다음 세션이 다시 읽는 인계 메모입니다.

</details>

### 자리를 비운 사이 끝나는 실행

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

**복원 지점.** 보고서에 실행 id가 적힙니다. 프로젝트 폴더에서 `npx @litfamily/litmuse@latest restore <run id>`를 실행하면 저장해 둔 파일이 실행을 시작할 때의 모습으로 돌아오고, `--exact`를 더하면 그 뒤에 새로 생긴 파일도 지웁니다. 최근 실행 다섯 개까지 남습니다. 사본에는 `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, 5 MB가 넘는 파일, 자기 `.git`을 가진 폴더가 빠지므로 복원도 그것들은 건드리지 않습니다. 500 MB나 파일 50,000개를 넘는 프로젝트는 복원 지점이 없고, 그 실행은 그렇다고 알린 뒤 대신 묻습니다. 이미 내 컴퓨터를 떠난 단계는 복원으로 되돌릴 수 없습니다.

**묻는 실행.** `autonomy ask`에서는 가드가 읽기 명령, 계획의 검사, 저장소 자체의 테스트와 검사 명령, package.json이 선언한 npm 스크립트(릴리스처럼 읽히는 것은 빼고), 읽기만 하는 기다림 반복문, 프로젝트 안의 스크립트만 통과시킵니다. 위의 push 같은 나머지 단계는 정확한 글과 폴더와 함께 보관되고, 모델은 남은 일을 이어 갑니다. 프로젝트와 모든 Scope root 밖을 읽는 명령은 보관하지 않고 거절하며, `Scope roots:` 줄을 더하라는 안내를 붙입니다. 실행이 할 수 있는 일을 다 하면 둘 중 하나로 끝납니다. 모든 줄에 체크가 있고 검사가 통과하면 위처럼 스스로 닫힙니다. 사람이 필요한 일이 남았으면 마지막 답이 `WAITING-ON-USER:`로 시작하는 받은편지함 하나입니다. 최근에 보관된 단계를 바깥 단계부터 번호를 붙여 줄임 없이 보여 주고, 폴더는 프로젝트 루트와 다를 때만 적습니다. 이어서 기다리는 줄과 할 수 없는 줄, 그리고 한 줄에 하나씩 답을 적습니다. 도중의 거절은 모두 `Not a crash: LitMuse's start-work guard stopped this call on purpose.`로 시작합니다. 답은 프롬프트 하나로 합니다.

- `lit approve`(`lit 승인`)는 보여 준 로컬 단계를 실행합니다. 읽기 전용 Scope root 안에 폴더를 만드는 일 같은 것입니다. 보여 준 폴더 쓰기 권한도 줍니다.
- `lit approve x`를 정확히 그대로 치면 보여 준 바깥 단계(push, tag, publish, 삭제, 설치)까지 실행합니다.
- `lit deny`(`lit 거절`)는 보관된 단계를 모두 버리고 계속 거절합니다. `lit clear`(`lit 비우기`)는 목록만 비우고 아무것도 거절하지 않으므로, 같은 단계가 다시 보관될 수 있습니다. `lit skip-row 2`는 2번 줄을 건너뜁니다. `lit pause`(`lit 멈춤`)와 `lit resume`(`lit 재개`)은 실행을 멈추고 다시 돌립니다. `lit lane-finalize <lane>`은 기록이 낡아 버린 도우미를 닫아 실행이 끝날 수 있게 합니다.

30분보다 오래전에 보여 준 목록에 답하면 아무것도 실행하지 않고 지금의 목록을 다시 보여 주며, 다음 답이 그 목록을 실행합니다. 12시간 동안 다시 요청되지 않은 보관 단계는 목록에서 빠집니다. 모든 단계는 실행 직전에 다시 검사하고, 100초를 넘긴 단계는 멈춘 뒤 보관 상태로 남깁니다. 실패한 단계는 보관 상태로 남고, 같은 턴에 보관된 뒤쪽 단계만 붙잡아 둡니다. 나머지는 그대로 실행하고, 답에 실패한 단계를 모두 적습니다.

**두 방식 모두.** 비밀 파일, 실제 홈 폴더, 저장된 자격 증명이나 환경 전체를 출력하는 명령(`printenv`, 인자 없는 `env`, `export -p`, `gh auth token`, `git credential fill`, `cat .git/config`)은 보관하지 않고 바로 거절하므로 어떤 답으로도 다시 실행되지 않습니다. `lit cancel`은 프로젝트의 어느 폴더에서든 실행을 끝냅니다. 같은 프로젝트의 다른 세션은 실행을 지켜볼 수는 있어도, 첫 세션에서 `lit cancel`을 치거나 조용한 15분이 지나기 전에는 아무것도 바꾸지 못합니다. 프로젝트 안의 스크립트는 작성자가 쓴 일을 여전히 무엇이든 할 수 있으니, 계획이 부르는 스크립트는 믿을 만한 것이어야 합니다. Muse는 훅 글을 사용자에게 보여 주지 않습니다. 그래서 완료 줄, 보고서, 받은편지함은 모델의 답으로만 전달되고, 훅은 모델에게 그 글을 그대로 옮기라고 말합니다.

계획에 넣을 수 있는 줄이 세 가지 더 있습니다. `Run charter: commit on feat/qa in .`는 그 브랜치에 평범한 커밋을 허락합니다. 쓰기 가능한 `Scope roots:` 줄이 덮는 곳이면 프로젝트 밖 저장소도 됩니다. amend, `--no-verify`, `git add -A`, push, tag는 들어가지 않고, `git merge`, `cherry-pick`, `revert`, `rebase`, `am`, `pull`도 현재 브랜치의 charter가 있어야 합니다. `goal: native`는 Muse 자체 목표도 거는데, 이 목표는 `WAITING-ON-USER:` 답이 나오거나 30턴이 지나면 늘 스스로 끝납니다. 모델이 할 수 없는 줄 밑에는 `IMPOSSIBLE: <이유>`가 붙고, 실행은 다음으로 넘어갑니다.

### `lit` 없이 받는 제안

`lit`이 없는 프롬프트도 힌트를 받을 수 있습니다. lit-scientific-visualization 사본을 설치해 두고 `plot this csv`라고 치면, 모델은 그 스킬이 맞을 수 있다는 말을 "none of these"와 함께 듣고 요청을 보고 직접 정합니다. 이렇게 권하는 것은 설치된 확장뿐이고, 핵심 스킬은 `lit`을 기다립니다. 맞는 것이 없으면 아무것도 붙지 않습니다. 슬래시 명령에는 아무것도 붙지 않습니다. 각 힌트 규칙은 봉인된 시험 세트에서 맞는 프롬프트를 85% 이상 찾고, 비슷하지만 아닌 프롬프트에는 10% 이하로만 반응한 뒤에 실렸습니다. 이 시험 세트는 평소 검사와 따로 한 번만 채점했습니다.

### 계획 턴에서 할 수 있는 일

`lit plan` 턴은 계획 전용이며, PreToolUse 훅이 허용 목록으로 이를 지킵니다. 목록에 없는 도구는 MCP 도구와 나중에 Muse에 추가되는 도구까지 모두 거부됩니다. 계획 턴 중에 경로 상태가 사라지거나 깨져도 제한은 그대로 유지됩니다.

<details>
<summary>허용 목록, 도구별로</summary>

- **읽기 도구:** `read_file`, `search`, `read_skill`, `web_search`, `web_fetch`, `read_memory`, `work_status`, `work_list`, `subagent_status`, `subagent_wait`, `subagent_read_result`, `subagent_cancel`, `request_user_input`, `get_goal`, `cron_list`.
- **파일 쓰기**(`write_file`, `edit_file`, `apply_patch`, `delete_file`)는 `..`와 심볼릭 링크를 풀어 본 뒤 `plans/`와 `.litmuse/` 안에서만 허용합니다.
- **셸**(`bash`, `exec_command`, `shell`)은 `ls`, `cat`, `head`, `tail`, `wc`, `rg`, `git log|status|diff|show` 중 하나를 허용된 플래그로만 쓴 단일 명령일 때 통과합니다. `;`, `&`, `|`, `<`, `>`, 백틱, `$`, 줄바꿈이 들어가면 거부되고, `bash_input`도 거부됩니다.
- **자식 에이전트**는 읽기 전용 `litmuse/*` 에이전트(lit-planner, librarian-researcher, lit-verifier, quality-reviewer, 한국어 글 에이전트)만 띄울 수 있습니다.

경로 상태는 프로젝트 밖 `~/.local/state/litmuse/`에 두어 계획 턴의 어떤 도구도 닿지 못합니다. 훅마다 선언된 명령에 코드 digest가 들어 있어서, 업데이트로 훅이 바뀌면 Muse가 승인을 다시 묻습니다.

</details>

## 알아서 쓰는 스킬과 자식 에이전트

프롬프트를 `lit`으로 시작하면 LitMuse가 맞는 스킬을 고르고, 각 스킬의 핵심 단계를 모델에게 줍니다. 낱말 없는 `lit <작업>`은 lit-loop로 돌고, 작업에 맞는 스킬이 모두 경로 옆에 최대 여덟 개까지 붙습니다. `lit +debug`는 디버깅을 더하고, `lit refactor`는 그 자체로 한 경로이며, `litmuse why "<프롬프트>"`는 아무것도 실행하지 않고 그 프롬프트의 경로, 그 경로를 고른 규칙, 스킬 계획을 보여 줍니다.

스킬 일곱 개는 핵심 단계 몇 줄을 함께 실어 보내서, 모델이 스킬 전체를 불러오지 않고도 그 단계를 갖게 합니다. debugging, refactor, review-work, litresearch, structural-search, lit-humanizer, lit-crucible입니다. 모델은 첫 파일 변경 전에 `Skills: litresearch use`(또는 `litresearch skip: <이유>`) 같은 한 줄을 쓰고 그 단계를 따릅니다. 이 줄은 마지막 답에도 다시 적습니다. LitMuse가 확인할 수 있는 답이 마지막 답뿐이기 때문입니다. 계획한 스킬이 `read_skill`로 불려 오지도 건너뛰어지지도 않았으면 턴이 끝날 때 한 번 요청하고, 핵심 단계로 모자라면 스킬 전체를 불러올 수 있습니다.

모델은 일이 도우미 값을 하는 모양일 때도 도우미를 부릅니다. 사다리는 네 단이고, 프롬프트의 말로 읽습니다.

- **검토.** 위험한 변경(마이그레이션, 보안, 로그인·토큰 코드, 릴리스)은 끝내기 전에 새 검토 에이전트 하나가 봅니다. 검토 에이전트는 5분쯤에서 멈추고 가장 있을 법한 실패부터 보고하라는 말을 듣습니다.
- **대량.** 비슷한 항목이 수십 개면 먼저 크기와 비용을 알려 주고 한 번 묻습니다. 내가 `yes`라고 하기 전에는 모델이 직접 하나씩 처리합니다.
- **병렬.** 이름을 댄 여러 패키지에 걸친 일은 패키지마다 자식 에이전트를 하나씩 두고, 파일을 쓰면 각자 worktree에서 일합니다. 합치는 것과 패키지마다의 테스트는 모델이 직접 돌립니다.
- **탐색.** 저장소 전체를 읽는 일은 읽기만 하는 탐색 에이전트 하나가 맡아 파일과 줄 번호가 달린 짧은 목록을 돌려줍니다.

그 밖의 일은 작은 수정까지 모두 한 번에 끝냅니다. start-work 실행 중에는 도우미도 실행 가드를 따릅니다. 처음에는 읽기 전용 `litmuse/*` 에이전트만 시작하고, `litmuse/lit-executor`는 내 Muse가 SubagentStart 훅에 자식 세션을 한 번 알려 준 뒤에 시작합니다. 그래야 자식의 호출도 같은 가드를 만납니다.

이 모든 것은 `lit`이라는 말이 있어야 일어납니다. `lit`으로 시작하거나 끝나지 않는 프롬프트에는 경로도, 계획 가드도, 실행도, 스킬 단계도, 도우미도 없습니다. 받을 수 있는 것은 [`lit` 없이 받는 제안](#lit-없이-받는-제안)에 나오는 제안 하나뿐이고, 맞는 규칙이 없으면 아무것도 붙지 않습니다.

## 업데이트와 제거

업데이트하려면 설치 명령을 다시 실행하세요. 고른 끝 모양은 유지됩니다. 전부 지우려면 `uninstall`을 실행하고(미리 보려면 `--dry-run`), 규칙 파일의 블록도 함께 빠집니다. `--round`로 추가한 아이콘 글꼴도 그대로라면 지워지며, 그러면 다른 제품의 끝이 네모로 보일 수 있습니다. 프로젝트 안의 계획과 `.litmuse/` 폴더는 그대로 남습니다.

`update`는 먼저 npm 레지스트리를 확인합니다. 더 새 LitMuse가 나와 있으면 그 버전을 알려 주고 `npx @litfamily/litmuse@latest update`를 출력한 뒤 멈춥니다. 업데이트는 그 새 사본이 맡습니다. `--offline`은 확인을 건너뛰고 그렇게 했다고 말합니다.

| 작업 | 명령 |
| --- | --- |
| 설치 | `npx @litfamily/litmuse@latest install` |
| 미리 보기 | `npx @litfamily/litmuse@latest install --dry-run` |
| 업데이트 | `npx @litfamily/litmuse@latest update` |
| 확인 | `npx @litfamily/litmuse@latest doctor` |
| 제거 | `npx @litfamily/litmuse uninstall` |

## 문제 해결

**Muse가 다른 도구용 개인 규칙과 스킬도 읽습니다.** Muse는 다른 코딩 도구용으로 써 둔 개인 규칙과 개인 스킬(사용자 규칙 파일, 개인 스킬 폴더 등)도 함께 읽고, 그 규칙은 사용자 것이므로 LitMuse는 이 동작을 그대로 둡니다. 대신 세션 컨텍스트로 lit 경로마다 LitMuse 스킬을 쓰도록 안내합니다.

**`doctor`가 개인 스킬을 경고합니다.** 개인 스킬 이름이 LitMuse 스킬과 같거나 다른 도구의 플러그인 폴더에서 온 경우입니다. 깨끗한 실행이 필요하면 `/settings`에서 "Personal rules fallback"과 "Personal skills fallback"을 끄고, 헤드리스 실행은 `muse exec --no-foreign-personal-context`를 쓰세요(1.4.11의 대화형 `muse`는 이 플래그를 받지 않습니다).

**`doctor`가 `INFO leftover`를 보여 줍니다.** LitMuse는 이제 엔진 런타임을 싣지 않습니다. 0.1.11까지의 릴리스는 엔진을 `~/.local/share/litmuse/runtime/`에 캐시했고 `uninstall`은 그 폴더를 지우지 않았습니다. 이제 그 폴더를 읽는 것은 없으므로(확장은 자기 엔진을 따로 준비합니다) 공간을 비우려면 지우세요.

**lit-team이 `team state lock timed out`으로 멈춥니다.** lit-team 스크립트는 팀 파일을 고치는 동안 팀 폴더에 잠깐 잠금을 걸고, 도중에 죽은 프로세스는 그 잠금을 남길 수 있습니다. 남은 잠금은 다음 명령이 알아서 치웁니다. 주인 기록 없이 5초(stale 기간이 더 길면 그 기간)보다 오래된 잠금, 프로세스가 사라진 잠금, 10분 넘게 잡힌 잠금이 대상이고, 마지막 것은 그 프로세스 번호를 지금 다른 프로그램이 쓰고 있어도 치웁니다. 그래도 메시지가 나오면 잠금 폴더와 잡고 있는 쪽이 함께 적힙니다(`held by pid <n> for <s> s` 또는 `with no owner record`). 살아 있는 쪽은 다른 세션에서 아직 도는 lit-team 명령이니 끝나기를 기다리세요. 도는 것이 없다면 이 프로젝트의 다른 Muse 세션을 닫고, `.litmuse/team/<team-id>/` 아래 적힌 `.lock` 폴더를 지우면 됩니다.

## 참고 자료

처음 설치할 때 필요 없는 내용은 [docs/reference_ko-KR.md](./docs/reference_ko-KR.md)에 있습니다: [훅별 설명](./docs/reference_ko-KR.md#훅), [카드 뒤의 실시간 기록](./docs/reference_ko-KR.md#카드-뒤의-실시간-기록), [Muse 자체 규칙 파일의 짧은 블록](./docs/reference_ko-KR.md#muse-자체-규칙-파일의-짧은-블록).

### 안전

설치기는 `~/.local/share/litmuse/`에 쓰고, `muse` CLI를 거쳐 Muse의 플러그인 저장소와 설정에 쓰며, `~/.claude`와 `~/.codex` 아래에는 아무것도 쓰지 않습니다. 이 밖에는 `--round`일 때만 사용자 글꼴 폴더에 아이콘 글꼴과 라이선스를 씁니다. 훅은 실패해도 세션을 막지 않고 그대로 통과시킵니다. start-work 실행은 자기 상태를 프로젝트 밖에 두고, 두 실행 방식 모두에서 비밀과 실제 홈 폴더와 자격 증명을 출력하는 명령을 거절하며, 묻지 않는 실행은 먼저 복원 지점을 저장합니다([자세히](#자리를-비운-사이-끝나는-실행)).

<details>
<summary>설치기와 <code>extensions</code>가 쓰고, 백업하고, 거부하는 것</summary>

- **먼저 백업.** 설치기는 `~/.config/muse/settings.json`과 Muse의 `installed.json`을 먼저 백업하며, Muse 인증 파일은 열어 보지 않습니다. 이 밖에 손대는 파일은 Muse의 사용자 규칙 파일 하나뿐이고, 그것도 표시된 자기 블록 안에서만 씁니다([자세히](./docs/reference_ko-KR.md#muse-자체-규칙-파일의-짧은-블록)).
- **거부.** 번들 폴더가 심볼릭 링크이거나, 다른 사람의 파일이 들어 있거나, 설치 후 수정되었으면 교체를 거부합니다.
- **아이콘 글꼴.** `--round`는 `SymbolsNerdFontMono-Regular.ttf`와 `SymbolsNerdFontMono-LICENSE.txt`만 씁니다. 압축 파일과 두 파일은 고정된 SHA-256과 같아야 하고, 이미 있는 파일은 바꾸지 않으며, 링크된 폴더는 거부합니다. 추가한 파일은 LitMuse 폴더의 `icon-font.json`에 적힙니다. 어디서 실패하든 설치는 성공하고 이유를 알려 줍니다.
- **테스트로 고정.** `~/.claude`와 `~/.codex` 아래에는 아무것도 쓰지 않으며, 테스트가 이를 고정합니다.
- **`extensions`**는 `--yes`를 붙였을 때만 쓰고, 그때도 세 곳에만 씁니다. Muse 사용자 스킬(`muse skills install`과 `uninstall`을 거쳐), `~/.config/muse/extension-backups/`, 그리고 `~/.cache/litmuse/extensions-src`의 자기 클론입니다. 이 중 어느 곳이든 링크된 폴더면 첫 변경 전에 멈춥니다.

</details>

## 패밀리

LitMuse는 LitFamily 패키지 일곱 개 가운데 하나이고, 표지의 제품 이름 줄이 그 일곱 패키지를 모두 보여 줍니다. 패키지마다 코딩 에이전트 하나에 같은 작업 방식을 들여오며 각자 따로 설치되어 동작하므로, 쓰는 에이전트에 맞는 하나만 설치하면 됩니다.

## 라이선스

MIT, © LitMuse contributors. LitMuse는 독립 커뮤니티 프로젝트이며 Meta와 제휴하거나 Meta의 보증을 받은 프로젝트가 아닙니다.

LitMuse와 LitFamily 이름, 로고, 마스코트 그림에는 [TRADEMARK.md](./TRADEMARK.md)가 적용됩니다.
