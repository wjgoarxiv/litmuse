<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. litmuse status --card가 그린 start-work 경로의 모서리가 둥근 카드가 단계 지도, 작업 게이지, 스킬 알약, 레인과 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며 여덟 제품 이름 줄에서 LITMUSE가 켜지고, 아래에서는 셸 프롬프트에 그 명령이 놓여 있습니다." /></picture></p>

<h1 align="center">LitMuse</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitMuse는 Muse Code에 붙이는 추가 기능입니다. Muse가 "다 됐어요"라고 말하기 전에 자기 작업을 직접 확인하게 하고, 다음 세션이 이번에 멈춘 자리에서 시작하도록 기록을 남기게 합니다.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litmuse"><img src="https://img.shields.io/npm/v/@litfamily/litmuse?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litmuse/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litmuse?style=flat" alt="GitHub stars" /></a>
</p>

Muse에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 합니다. 그런데 다음 날 보니 테스트는 한 번도 돌지 않았습니다. 새 세션을 열면 프로젝트 설명을 처음부터 다시 해야 합니다.

LitMuse를 쓰면 같은 요청에 `lit`만 붙이면 됩니다. Muse는 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적어 두고, 실패하는 테스트를 추가해 통과시킨 뒤, 무엇을 확인했고 무엇은 확인하지 못했는지 알려 줍니다. 작업을 멈출 때 `lit handoff`라고 치면 Muse가 기록을 남깁니다. 다음 세션에서 `lit now`를 치면 어디서 이어 가면 되는지 알려 줍니다.

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#이런-화면을-봅니다">화면 예시</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md">참고 문서</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#안전">안전</a> &nbsp; <a href="./README.md">English</a></p>

<p align="center"><img src="./docs/assets/readme/demo-ko.webp" width="960" alt="Muse Code 옆 창에서 `litmuse status --card --watch`를 돌리는 무음 반복 영상이며, 여덟 단계마다 자막이 붙습니다. 프롬프트 &quot;lit --shout 플래그가 대문자로 출력되게 고치고, 테스트도 같이 만들어 줘&quot;를 보내면 답변이 LIT IGNITED · lit-loop로 시작하고 카드가 지도의 PIN을 밝힙니다. 테스트를 쓰면 RED로, 코드를 고치면 GREEN으로 옮겨 가고, 테스트가 통과하고 node greet.js --shout Ada가 HELLO, ADA!를 출력하면 VERIFY로 갑니다. 두 번째 검토자 lit-verifier가 카드에 레인으로 나타났다가 끝나고, 마지막 요약이 무엇을 확인했는지 적습니다." /></p>

위 영상은 요청 하나가 끝나기까지의 한 판입니다. 위쪽 창에서는 Muse가 일하고, 아래쪽 창에서는 LitMuse 카드가 경로를 알려 주고, 테스트가 실패했다가 통과하는 동안 지도를 따라 움직이며, 두 번째 검토자가 결과를 확인하는 모습도 보여 줍니다.

<p align="center"><sub>카드는 LitMuse가 직접 만든 출력입니다. 이전 릴리스로 찍어서 지금과 모양이 조금 다릅니다. 그 주변의 Muse 화면은 다시 그린 것이고, 마지막 장면은 15분 뒤입니다.</sub></p>

## 설치

Node.js 20 이상과, 한 번 로그인해 둔 Muse Code가 있으면 됩니다. 아무 폴더에서나 실행하세요.

```bash
npx @litfamily/litmuse@latest install
```

설치기는 어디에 무엇을 쓸지 먼저 모두 보여 주고, 짧은 질문을 최대 네 개 합니다.

| 질문 | Enter를 누르면 | 무엇을 묻나 |
| --- | --- | --- |
| Approvals (실행 허용) | 아니요 | LitMuse의 훅 10개와 에이전트 11개를 Muse가 실행해도 되는지 |
| Rules file | 예 | Muse 규칙 파일에 짧은 LitFamily 구역을 넣을지 |
| Auto handoff | 지금 설정 유지 (처음에는 꺼져 있고, 40%가 무난합니다) | 컨텍스트가 몇 퍼센트 찼을 때 인계 메모를 쓸지, 끔부터 99%까지 |
| Extensions | 아니요 | 발표자료, 문서, 엑셀, 그림, 웹 화면, 영상, 3D 장면을 만드는 스킬 17개를 지금 설치할지 |

**Approvals에서는 `y`를 누르세요.** Muse는 사용자가 승인한 뒤에만 플러그인의 훅과 에이전트를 실행하는데, `lit`이라는 말을
알아듣는 것이 바로 훅입니다. 승인하지 않으면 스킬과 명령은 쓸 수 있어도 `lit`으로 시작하는 요청, 위험한 명령을 막는 장치, 인계 메모는
켜지지 않습니다.

<p align="center"><img src="./docs/assets/showcase/install-ask.webp" width="820" alt="설치의 첫 질문 LIT 1/3, Approvals [y/N]. Muse는 플러그인 훅과 에이전트를 승인한 뒤에야 실행합니다. Yes는 21개(훅 10개, 에이전트 11개)를 지금 승인하고, No는 나중에 쓸 명령을 출력합니다. 버튼 두 개 가운데 No가 기본값이고, 아래에는 l을 누르면 21개를 모두 보여 준다는 안내가 있습니다." /></p>

이미 아니요를 골랐다면 같은 명령을 다시 실행해 `y`를 누르거나, 설치기가 출력한 `muse plugins approve …` 줄을 실행하면 됩니다.
업데이트한 뒤에는 Muse가 에이전트와, 코드가 바뀐 훅의 승인을 다시 묻습니다. 끝나면 Muse를 종료했다가 다시 시작하세요.

먼저 보고 싶다면 `npx @litfamily/litmuse@latest install --dry-run`을 쓰세요. 계획만 보여 주고 아무것도 쓰지 않습니다.
[설치 단계와 쓰는 곳](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#설치가-하는-일), [모든 설치 옵션](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#설치-옵션)은 참고 문서에 있습니다.

코딩 에이전트에게 맡기고 싶다면 아래 프롬프트를 붙여 넣으세요. 무엇이 바뀌는지 먼저 보여 주고, 좋다고 답할 때까지 기다립니다.
승인은 직접 하게 됩니다.

<details>
<summary>코딩 에이전트용 설치 프롬프트</summary>

아무 폴더에서 연 코딩 에이전트에 아래를 붙여 넣으세요.

```text
Meta Muse Code용 LitFamily 플러그인인 LitMuse를 설치해 줘. "npx --yes @litfamily/litmuse@latest install --agent"를 실행하면 같은 단계가 나와.
공식 npm 패키지 @litfamily/litmuse만 쓰고 다른 출처는 더하지 마. 다만 3번에서 내가 분명히 예라고 답한 묶음은 예외야. 훅 승인, 신뢰, 로그인은 나 대신 하지 마.
1. Node.js 20 이상과 muse가 PATH에 있는지 확인해 (muse --version).
2. 미리 보기: npx --yes @litfamily/litmuse@latest install --dry-run
   무엇이 바뀌는지 보여 줘.
3. 기본값과 함께 나에게 물어봐.
   - 모두 기본값으로 할까? (예)
   - Muse 사용자 규칙 파일에 짧은 LitFamily 블록을 넣을까? (예, 넣지 않으려면 아래의 모든 install, update 명령에 --no-agent-file 추가, 한 번의 실행에만 적용돼)
   - LitMuse 훅과 에이전트를 승인할까? (아니요, muse plugins approve 명령은 내가 직접 실행해)
   - github.com/wjgoarxiv/wjgoarxiv-skills의 wjgoarxiv-skills 묶음(발표자료, 문서, 엑셀, 그림, 웹 화면, 커버, 영상, 3D 장면을 만드는 스킬 17개; 3D 렌더링에는 Blender가 필요하고 묶음은 이를 설치하지 않아)을 설치할까? (아니요; 답이 없거나 "모두 기본값"이면 아니요야. 아무것도 설치하지 말고 더 말하지 마)
   - 컨텍스트가 몇 퍼센트 찼을 때 인계 메모를 쓸까, 1에서 99 사이 또는 끔? (끔, 퍼센트를 정하려면 install 명령에 --auto-handoff 40 추가, 40이 무난한 시작값이고 모든 프로젝트에 적용돼)
   - 모든 프로젝트에 설치할까? (예, 지금 프로젝트에만 하려면 --scope project 추가)
   아이콘 글꼴도 알려 줘: install과 update는 아이콘 글꼴이 없을 때만 SymbolsNerdFontMono-Regular.ttf와 라이선스 파일을 macOS는 ~/Library/Fonts, Linux는 ${XDG_DATA_HOME:-~/.local/share}/fonts 에 추가해. 묻지 않고 옵션도 필요 없어. Windows에서는 추가하지 않아. 내려받기가 실패해도 한 줄만 출력하고 설치는 끝까지 가.
   내가 보게 될 화면도 알려 줘: 상태 카드야. 옵션 없이 쓸 수 있고, 내 터미널에서 npx --yes @litfamily/litmuse@latest status --card 를 실행하면 돼.
4. 내가 좋다고 하면 설치: npx --yes @litfamily/litmuse@latest install --yes
   묶음은 내가 분명히 예라고 했을 때만, 위 설치가 끝난 뒤에: npx --yes @litfamily/litmuse@latest extensions install --all --yes
   (git과 muse가 PATH에 있어야 해. STOP이나 FAIL이 나오면 그 줄을 보여 주고 멈춰). 설치 명령의 --yes는 묶음에 대한 동의가 아니야.
   나중에 업데이트: npx --yes @litfamily/litmuse@latest update --yes
5. 확인: 설치 출력에 ROUND_ENDS: 로 시작하는 줄이 있어야 해. 그다음 npx --yes @litfamily/litmuse@latest doctor 를 실행해.
   "LitMuse doctor: PASS"면 통과야. 내가 승인하기 전에는 "approvals needed"와 종료 코드 1이 정상이야. FAIL로 시작하는 줄이 있으면 실패한 단계니까 그 줄을 보여 주고 멈춰.
6. 상태 카드를 볼 터미널에서 이것을 보여 주고 양쪽 끝이 둥근지 물어봐:  LIT 
   둥글면: 할 일 없음.
   네모 상자나 물음표면: 글꼴이 설치됐다고 터미널이 그 글꼴을 쓰는 것은 아니야. 둥근 끝을 쓰려면 내가 터미널 글꼴을 전체 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를 대체 글꼴로 추가할게 (iTerm2는 Non-ASCII Font, VS Code는 terminal.integrated.fontFamily, kitty는 symbol_map). Terminal.app에는 대체 글꼴 설정이 없어서 글꼴 자체를 전체 Nerd Font로 바꿔야 해.
   SSH나 휴대폰이거나 답이 없으면 그대로 둬.
7. "Written:" 목록, 거부한 것, 출력된 muse plugins approve 명령을 보여 줘. 그 명령을 실행하고, Muse를 끄고 다시 시작하고, 로그인하고, 폴더나 Git 저장소를 신뢰하는 일은 나만 해.
```

</details>

## 빠른 시작

프로젝트에서 `muse`로 Muse를 열고 평소처럼 부탁하세요. 앞이나 끝에 `lit`만 붙이면 됩니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

답은 `🔥 LIT IGNITED · lit-loop 🔥`로 시작합니다. Muse는 실패하는 테스트를 쓰고, 버그를 고치고, 테스트를 다시 돌린 뒤
무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다.

일이 도는 중에 어디까지 왔는지 모르겠으면 `lit now`라고 치거나, 그냥 "내가 뭐하면 돼?"라고 물어보세요. 지금 어디쯤인지,
무슨 일이 돌고 있는지, 내가 할 일이 있는지 짧게 답합니다. 할 일이 없을 때도 많고, 하던 일은 멈추지 않습니다.

하루를 마칠 때는 `lit handoff`라고 치세요. 다음 날 새 세션에서 `lit now`를 치면 최근 세션을 통틀어 이어서 할 일 하나를
보여 줍니다. `lit adhd`라고 쳐도 똑같습니다.

`lit`을 붙이지 않은 요청은 평소의 Muse Code 그대로 처리됩니다. LitMuse가 덧붙이는 것은 둘입니다.
지금 상황을 물었을 때의 답과 [설치해 둔 확장을 알려 주는 힌트](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#lit-없이-받는-제안)입니다.

## 이렇게 입력합니다

대부분은 `lit <할 일>`이면 충분합니다. 큰 일은 한 단계씩 나아가세요. 각 단계가 남긴 파일을 다음 단계가 읽습니다.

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
| 지금 뭘 하면 되는지 알기 | `lit now` | 이 세션이 어디쯤인지와 내가 할 일. 새 세션에서는 이어서 할 일 하나 |
| 모든 세션 한눈에 보기 | `lit now 자세히` | 막대와 남은 일, 잊지 말 것을 모은 보드와 세션별 요약 |

[더 많은 시작 방법](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#시작하는-방법) · [스킬 33개 모두 보기](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#들어-있는-것) ·
[모든 명령과 설정](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#명령과-설정)

## 이런 화면을 봅니다

여기 그림은 모두 예시 프로젝트를 놓고 LitMuse 코드가 직접 그린 것입니다. 위의 설치 그림은 실제 Muse 대신 테스트용 프로그램으로 찍었습니다.

**일하는 동안에는** LIT 카드가 지금 단계, 다음 계획 줄, 옆에서 도는 도우미를 보여 줍니다. Muse 화면에는 플러그인이 그릴 자리가
없으므로, 같은 프로젝트 폴더에서 창을 하나 더 열어 카드를 띄우세요.

```bash
npx @litfamily/litmuse@latest status --card --watch
```

<p align="center"><img src="./docs/assets/showcase/card-work.webp" width="820" alt="start-work 실행 중의 LIT 카드. 단계 지도에서 interview와 plan은 체크되고 work가 켜져 있으며, task 2/4와 다음 줄 3. Update the changelog, 실행 중인 lit-executor와 lit-verifier 두 레인, start-work 스킬 알약, main 브랜치, 계획 파일, 픽셀 노을이 보입니다." /></p>

`q`를 누르면 닫힙니다. Muse 안에서 `/lit-status`를 치면 같은 기록을 글로 볼 수 있습니다.

**긴 작업이 끝나면** 보고서 하나가 나옵니다. 끝난 것, 막힌 것과 그 이유, 건너뛴 것, 파일을 되돌리는 명령이 들어 있습니다.
보고서는 훅이 쓰고, Muse가 그대로 옮겨 줍니다.

<p align="center"><img src="./docs/assets/showcase/zero-touch-end.webp" width="820" alt="실행이 끝날 때 Stop 훅이 Muse에게 건네는 글. 계획이 완료되었고, 건너뛴 단계 넷(npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags)은 직접 실행할 수 있게 적혀 있으며, 실행을 시작할 때의 모습으로 되돌리는 복원 명령이 있습니다." /></p>

**돌아왔을 때는** 새 세션에서 `lit now`라고 치세요. 최근 세션과 계획, Git을 읽고 무엇이 바뀌었는지, 지금 할 일 하나, 그대로 입력할 말을
여섯 줄쯤으로 답합니다. `lit now 자세히`는 모든 세션을 모은 보드를 엽니다.

<p align="center"><img src="./docs/assets/showcase/adhd-verdict-ko.webp" width="820" alt="litmuse rewind: 마지막 확인 이후 1개 끝남, 1개가 너를 기다림. 지금 할 일: payments-api에서 그 세션의 질문에 답하기. 입력: 없음 — payments-api에서 직접 답하기. 이유: 그 세션이 네 답을 기다림, 안 하면 계속 기다림. 읽음 2/2 세션." /></p>

[더 많은 화면: 끝난 카드, 답을 기다리는 목록, 모든 세션 보드, 핸드오프 기록](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#더-많은-화면)

## 자리를 비워도 이어집니다

`lit plan <할 일>`로 계획을 쓰고 `yes`라고 답하세요. LitMuse가 프로젝트 파일의 사본을 먼저 저장하고, Muse는 아무것도 묻지 않고
계획을 끝까지 처리합니다. push, 배포, 태그, 버전 올리기, 비밀 정보 읽기, 프로젝트 밖에 쓰기는 하지 않습니다. 커밋은 계획이
정해 준 브랜치에만 합니다. 하지 않는 단계는 건너뛰고,
직접 실행할 수 있게 보고서에 적어 둡니다.

결과가 마음에 들지 않으면 보고서에 있는 복원 명령을 실행하세요. 알아 둘 한계가 세 가지 있습니다. 이 보호 장치도 훅이라서 훅을
승인한 뒤에만 동작합니다. 명령을 완전히 격리해 주지는 않아서, 프로젝트에 원래 있던 스크립트가 하는 일까지는 막지 못합니다. 500 MB나 파일
50,000개를 넘는 프로젝트는 가장 큰 폴더를 빼고 사본을 저장합니다. 그 안의 변경은 되돌릴 수 없어서 실행이 폴더 이름을 알려 줍니다.

물어보는 편이 좋다면 `npx @litfamily/litmuse@latest config autonomy ask`를 쓰세요. 그런 단계를 목록 하나로 모아 두고 답을 기다립니다.
[두 실행이 움직이는 방식](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#스스로-끝나는-긴-실행)

## 확장

발표자료, 워드 보고서, 엑셀, 그림, 웹 화면, 짧은 영상, 3D 장면은 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 있는
확장 일곱 묶음이 만듭니다. 미리 준비할 것은 없습니다. `lit`을 붙여 발표자료를 부탁하면 Muse가 스킬을 설치할지 한 번 묻고, `y`라고 답하면
설치한 뒤 바로 만듭니다.
`3dscenes` 묶음에는 `lit` 전용 말이 없습니다. `npx @litfamily/litmuse@latest extensions install --family 3dscenes`로 추가하거나, 설치할 때 묶음에 예라고 답하세요.

<table>
<tr><td width="33%" valign="top"><img src="./docs/assets/parity/lit-pptx-deck.png" width="260" alt="lit-pptx로 만든 현황 발표자료. KPI 줄과 단계별 테스트 증가 막대 차트가 있습니다." /><br /><b>lit-pptx</b> · 발표자료</td><td width="33%" valign="top"><img src="./docs/assets/parity/pid-reactor-feed.webp" width="260" alt="기기를 실제 모양대로 그린 반응기 공급 계통 P&amp;ID. 원료 탱크 TK-101, 펌프 P-101, 가열기 E-101, 교반 반응기 R-101, 제어 밸브 TV-201과 LV-101, 안전 밸브 PSV-101, 범례와 표제란이 있습니다." /><br /><b>lit-schematic</b> · P&amp;ID, 팩의 예시</td><td width="33%" valign="top"><img src="./docs/assets/parity/3d-lab-rig.webp" width="260" alt="가스 하이드레이트 실험 장치를 실사처럼 렌더한 그림. 빨간 가스 실린더, 시린지 펌프와 가스 크로마토그래프, 유리 수조 속 뷰 셀이 놓인 실험대가 있고, 검은 호스 두 가닥으로 수조에 연결한 칠러가 있습니다." /><br /><b>3d-plant</b> · P&amp;ID로 만든 3D 렌더, 팩의 예시</td></tr>
</table>

| 묶음 | 만드는 것 |
| --- | --- |
| `decks` | 파워포인트 발표자료 |
| `documents` | 워드 보고서, 제안서, 원고 |
| `sheets` | 수식이 살아 있는 엑셀 파일 |
| `figures` | 다이어그램, P&ID와 단면도, 데이터 그래프 |
| `design` | 웹 화면, 다 만든 화면의 시각 검사 |
| `video-covers` | 짧은 영상과 README 커버 |
| `3dscenes` | 3D 장면: 모델, 조명과 재질, 에셋, 웹 뷰어, 점검 (렌더링에는 Blender가 필요하고 설치하지 않음) |

[직접 설치하기, 업데이트, 제거](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#확장)

## 점검, 업데이트, 제거

```bash
npx @litfamily/litmuse@latest doctor      # 모두 제자리에 있는지 확인
npx @litfamily/litmuse@latest update      # 최신 버전 받기
npx @litfamily/litmuse@latest uninstall   # LitMuse가 넣은 것 빼기
```

문제가 없으면 `doctor`가 `LitMuse doctor: PASS`로 끝납니다. 훅이나 에이전트 옆에 `APPROVAL NEEDED`가 보이면 Muse가 아직 승인을
기다리는 것이고, 실행할 명령이 옆에 나옵니다. 업데이트하면 승인을 다시 해야 할 수 있어서 LitMuse는 스스로 업데이트하지 않습니다.
제거해도 계획과 `.litmuse/` 폴더는 그대로 남습니다.

## 더 알아보기

| 문서 | 내용 |
| --- | --- |
| [참고 문서](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md) | 모든 설치 옵션, 카드, 핸드오프, 긴 실행, 스킬과 명령과 설정 전체 |
| [훅](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#훅) | 훅 10개가 각각 하는 일 |
| [안전](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#안전) | LitMuse가 쓰고, 백업하고, 거절하는 것 |
| [문제 해결](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#문제-해결) | `doctor`의 경고, 다른 도구에서 온 규칙과 스킬 |
| [Muse 앱](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#muse-앱) | 데스크톱 앱에서 되는 것과 터미널에서만 되는 것 |
| [상태 막대 프리셋](./docs/hud-preset.md) | 카드와 어울리는 `/hud`와 테마 설정 (영어) |
| [릴리스 기록](./CHANGELOG.md) | 버전별로 바뀐 것 (영어) |

## LitFamily

LitMuse는 여덟 형제 중 하나입니다. LitFamily 제품은 저마다 자기 코딩 에이전트에 맞춰 만들었고 따로 움직이니, 쓰는 것 하나만
설치하면 됩니다. [LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode),
[LitGrok](https://github.com/wjgoarxiv/litgrok), LitMuse, [LitGravity](https://github.com/wjgoarxiv/litgravity), [LitPi](https://github.com/wjgoarxiv/litpi)(pi와 oh-my-pi용)가 있고,
[LitFamily 페이지](https://github.com/wjgoarxiv/litfamily)에서 나란히 볼 수 있습니다.

LitMuse는 [MIT 라이선스](./LICENSE)로 배포합니다(© LitMuse contributors). 독립 커뮤니티 프로젝트이며 Meta와 제휴하거나 Meta의 보증을
받은 프로젝트가 아닙니다. LitMuse와 LitFamily 이름, 로고, 마스코트 그림에는 [TRADEMARK.md](./TRADEMARK.md)가 적용됩니다.
