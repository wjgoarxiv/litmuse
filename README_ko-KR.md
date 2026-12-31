<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. litmuse status --card가 그린 start-work 경로의 모서리가 둥근 카드가 단계 지도, 작업 게이지, 스킬 알약, 레인과 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며 여덟 제품 이름 줄에서 LITMUSE가 켜지고, 아래에서는 셸 프롬프트에 그 명령이 놓여 있습니다." /></picture></p>

<h1 align="center">LitMuse</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitMuse는 Meta의 터미널 코딩 에이전트 Muse Code에 붙이는 추가 기능입니다. 요청 앞에 <code>lit</code>을 붙이면 Muse가 직접 테스트하고 무엇을 확인했는지 알려 줍니다. LitMuse의 스크립트와 도우미 에이전트는 승인한 뒤에만 움직입니다.</p>

## 설치

```bash
npx @litfamily/litmuse@latest install
```

아무 폴더에서나 한 번만 실행하세요. Node.js 20 이상과, 한 번 로그인해 둔 Muse Code가 있어야 합니다.

- **먼저 살펴보기:** `npx @litfamily/litmuse@latest install --dry-run`은 계획만 보여 주고 아무것도 쓰지 않습니다.
- **다시 빼기:** `npx @litfamily/litmuse@latest uninstall`은 LitMuse가 Muse에 넣은 것을 지웁니다.

**그다음 할 일:**

1. **"Approvals"(실행 허용) 질문에서 `y`를 누르세요.** 여기서 Enter는 **아니요**입니다. LitMuse는 훅으로 동작합니다. 훅은 Muse가
   정해진 순간에 실행하는 작은 스크립트이고, `lit`이라는 말을 알아듣는 것도 훅입니다. Muse는 승인받지 않은 훅을 실행하지 않으므로,
   아니요를 고르면 `lit`이 켜지지 않습니다.
2. 질문이 최대 세 개 더 나옵니다. Enter로 넘기면 Muse 규칙 파일에 짧은 LitFamily 구역이 들어가고, 자동 인계 메모는 지금 설정 그대로
   남고(처음에는 꺼져 있습니다), 추가 스킬 17개는 **아니요**가 됩니다. macOS와 Linux에서는 아이콘 글꼴이 하나도 없으면 작은 글꼴을 묻지 않고 넣습니다.
3. Muse를 종료했다가 다시 시작합니다.
4. 프로젝트를 열고 다음 요청 앞에 `lit`을 붙여 보세요.

<p align="center"><img src="./docs/assets/showcase/install-ask.webp" width="820" alt="설치의 첫 질문 LIT 1/3, Approvals [y/N]. Muse는 플러그인 훅과 에이전트를 승인한 뒤에야 실행합니다. Yes는 21개(훅 10개, 에이전트 11개)를 지금 승인하고, No는 나중에 쓸 명령을 출력합니다. 버튼 두 개 가운데 No가 기본값이고, 아래에는 l을 누르면 21개를 모두 보여 준다는 안내가 있습니다." /></p>

Enter를 너무 빨리 눌렀다면 설치 명령을 다시 실행해 `y`를 누르면 됩니다. **업데이트한 뒤에는 다시 묻습니다.** 에이전트는 모두, 훅은 코드가
바뀐 것만 묻고, 예라고 답할 때까지 그 부분은 꺼져 있습니다.

[질문마다 Enter가 하는 일](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#설치-질문) ·
[설치기가 쓰는 곳 전부](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#설치가-하는-일) ·
[모든 설치 옵션](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#설치-옵션)

코딩 에이전트에게 맡겨도 됩니다. 아래 프롬프트를 붙여 넣으면 무엇이 바뀌는지 먼저 보여 주고, 좋다고 답할 때까지 기다립니다.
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

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litmuse"><img src="https://img.shields.io/npm/v/@litfamily/litmuse?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litmuse/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litmuse?style=flat" alt="GitHub 스타" /></a>
</p>

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#이런-화면을-봅니다">화면 예시</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#알아-둘-한계">한계</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md">참고 문서</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#안전">안전</a> &nbsp; <a href="./README.md">English</a></p>

## 이런 화면을 봅니다

**쓰기 전에는** Muse에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 말합니다. 다음 날 보니 테스트는 한 번도 돌지 않았습니다. 새 세션을
열면 프로젝트 설명을 처음부터 다시 해야 합니다.

**`lit`을 붙이면** 같은 요청이 이렇게 달라집니다. Muse는 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적습니다. 그다음 실패하는 테스트를
추가하고, 코드를 고치고, 테스트를 다시 돌립니다. 답 끝에는 무엇을 확인했고 무엇을 확인하지 못했는지가 나옵니다.

요청 하나가 처음부터 끝까지 처리되는 모습입니다. 위쪽 창에서는 Muse가 일합니다. 아래쪽 창은 하나 더 연 터미널이고, LitMuse의 상태 카드가
작업을 한 단계씩 따라갑니다.

<p align="center"><img src="./docs/assets/readme/demo-ko.webp" width="960" alt="Muse Code 옆 창에서 `litmuse status --card --watch`를 돌리는 무음 반복 영상이며, 여덟 단계마다 자막이 붙습니다. 프롬프트 &quot;lit --shout 플래그가 대문자로 출력되게 고치고, 테스트도 같이 만들어 줘&quot;를 보내면 답변이 LIT IGNITED · lit-loop로 시작하고 카드가 지도의 PIN을 밝힙니다. 테스트를 쓰면 RED로, 코드를 고치면 GREEN으로 옮겨 가고, 테스트가 통과하고 node greet.js --shout Ada가 HELLO, ADA!를 출력하면 VERIFY로 갑니다. 두 번째 검토자 lit-verifier가 카드에 레인으로 나타났다가 끝나고, 마지막 요약이 무엇을 확인했는지 적습니다." /></p>

<p align="center"><sub>영상은 이전 릴리스로 찍었고, 카드가 VERIFY에 있을 때 끝납니다. 카드는 LitMuse가 직접 만든 출력입니다. 그 주변의 Muse 화면은 다시 그린 것이고, 마지막 장면은 15분 뒤입니다.</sub></p>

## 빠른 시작

프로젝트에서 `muse`로 Muse를 열고 평소처럼 부탁하세요. 앞이나 끝에 `lit`만 붙이면 됩니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

답은 `🔥 LIT IGNITED · lit-loop 🔥`로 시작해 짧은 보고로 끝납니다. 대부분은 이것으로 충분합니다. 알아 두면 좋은 말이 몇 가지 더 있습니다.

| 입력 | 얻는 것 |
| --- | --- |
| `lit plan <할 일>` | `plans/`에 쓴 계획. `yes`라고 답하기 전에는 코드를 고치지 않습니다 |
| `lit review` | 다섯 갈래로 살펴본 검토. 문제부터 알려 줍니다 |
| `lit research <질문>` | 출처가 달린 답 |
| `lit handoff` | 만든 것, 확인한 방법, 남은 일을 적은 파일 |
| `lit now` | 일이 어디까지 왔는지와 내가 할 일. 할 일이 없을 때도 많습니다 |
| `lit cancel` | 돌던 작업을 멈춥니다 |

`lit`을 붙이지 않으면 LitMuse의 작업 흐름은 시작되지 않고, Muse는 평소처럼 일합니다. 예외가 두 가지 있습니다. "내가 뭐하면 돼?"처럼
상황만 물으면 `lit now`와 같은 답이 나옵니다. [확장](#확장)을 설치해 두었다면
[요청에 맞는 확장이 있다는 힌트](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#lit-없이-받는-제안)가 Muse에 전달되기도 합니다.

[입력할 수 있는 말 전부](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#시작하는-방법) ·
[모든 명령과 설정](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#명령과-설정)

## 이런 점이 좋습니다

### 무엇을 실행할지 직접 정합니다

LitMuse에는 훅 10개와 도우미 에이전트 11개가 들어 있고, 모두 승인을 기다립니다. 설치 질문에서 `l`을 누르면 답하기 전에 전체 목록을 볼 수
있습니다. 아니요를 고르고, 설치기가 출력한 `muse plugins approve …` 줄로 나중에 하나씩 승인해도 됩니다.

승인은 그때 승인한 코드에만 통합니다. 훅마다 자기 코드의 지문이 붙어 있어서, 컴퓨터에 있는 코드가 그 지문과 다르면 훅이 실행을 거부합니다.
LitMuse는 스스로 업데이트하지도 않습니다. 새 코드는 직접 업데이트를 실행할 때만 들어오고, 그때 다시 묻습니다.

승인하지 않아도 쓸 수 있는 부분이 있습니다. 스킬과 명령은 바로 됩니다. `/lit plan <할 일>`이 그런 예입니다. `lit`이라는 말, 푸시를 막는 장치,
파일 사본 저장, 자동 인계 메모는 훅을 승인해야 동작합니다. [훅마다 하는 일](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#훅)

### 자리를 비워도 이어집니다

`lit plan <할 일>`을 입력하고, 계획을 읽은 뒤 `yes`라고 답하세요. LitMuse가 프로젝트 파일의 사본을 저장하고, Muse가 계획을 한 줄씩
처리합니다. 그동안 LitMuse는 아무것도 묻지 않습니다. 푸시, 배포, 태그, 버전 올리기, 비밀 정보 읽기, 프로젝트 밖에 쓰기는 LitMuse가
막습니다. 그런 단계는 건너뛰고 따로 적어 둡니다.

끝나면 보고서 하나가 나옵니다. 아래 보고서에서는 계획이 모두 끝났고, 네 단계가 직접 할 일로 남았습니다.

<p align="center"><img src="./docs/assets/showcase/zero-touch-end.webp" width="820" alt="실행이 끝날 때 Stop 훅이 Muse에게 건네는 글. 계획이 완료되었고, 건너뛴 단계 넷(npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags)은 직접 실행할 수 있게 적혀 있으며, 실행을 시작할 때의 모습으로 되돌리는 복원 명령이 있습니다." /></p>

<p align="center"><sub>Muse는 스크립트가 쓴 글을 화면에 보여 주지 않습니다. LitMuse가 이 보고서를 건네면 Muse가 그대로 옮겨 줍니다.</sub></p>

결과가 마음에 들지 않으면 보고서의 마지막 명령을 프로젝트 폴더의 터미널에 붙여 넣으세요. 저장해 둔 파일이 작업을 시작할 때의 모습으로
돌아갑니다. 이때 밀려난 파일은 `.litmuse/restored-over/`에 남습니다.

자리를 비우기 전에 네 가지를 알아 두세요.

- 푸시를 막는 장치와 파일 사본은 훅을 승인해야 동작합니다.
- Muse가 원래 묻는 권한 질문은 그대로 나올 수 있고, 그 질문에 답할 때까지 작업이 멈춰 있을 수 있습니다.
- 사본을 저장하려면 Git이 필요합니다. Git이 없으면 위험할 수 있는 단계는 끝에서 내 답을 기다립니다.
- 커밋은 계획에 `Run charter: commit on <브랜치> in <저장소>` 줄이 있을 때만 합니다.

그때그때 물어보는 편이 좋다면 `npx @litfamily/litmuse@latest config autonomy ask`를 쓰세요. 그런 단계를 목록 하나로 모아 두고 답을 기다립니다.
[두 방식이 움직이는 법](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#스스로-끝나는-긴-실행)

### 오늘 멈추고 내일 이어 갑니다

멈추기 전에 `lit handoff`라고 치세요. Muse가 만든 것, 확인한 방법, 남은 일을 파일에 적고 어디에 두었는지 알려 줍니다. 다음에는 새 세션을 열고
`lit now`를 치세요. LitMuse가 최근 세션과 계획, Git을 살펴보고 이어서 할 일 하나를 알려 줍니다.

<p align="center"><img src="./docs/assets/showcase/adhd-verdict-ko.webp" width="820" alt="litmuse rewind: 마지막 확인 이후 1개 끝남, 1개가 너를 기다림. 지금 할 일: payments-api에서 그 세션의 질문에 답하기. 입력: 없음 — payments-api에서 직접 답하기. 이유: 그 세션이 네 답을 기다림, 안 하면 계속 기다림. 읽음 2/2 세션." /></p>

채팅이 너무 길어지면 Muse가 스스로 앞부분을 줄입니다. 훅을 승인했다면 LitMuse가 그 직전에 짧은 메모를 저장하고, 줄인 뒤에 Muse에게 다시
건넵니다. 더 자세한 메모를 미리 받을 수도 있습니다. 설치할 때나 나중에 비율을 정하면 되고, 처음에는 40%가 무난합니다. 채팅이 그만큼 차면 Muse가
메모를 쓰고 `/compact`를 입력하라고 알려 줍니다. 이 자동 인계 메모는 비율을 정하기 전까지 꺼져 있습니다
([자동 인계 메모](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#자동-핸드오프)).

### 옆 창에서 지켜볼 수 있습니다

Muse 화면에는 추가 기능이 그림을 그릴 자리가 없습니다. 그래서 LitMuse는 상태 카드를 다른 터미널 창에 그립니다. 같은 프로젝트 폴더에서 창을 하나
더 열고 실행하세요.

```bash
npx @litfamily/litmuse@latest status --card --watch
```

<p align="center"><img src="./docs/assets/showcase/card-work.webp" width="820" alt="start-work 실행 중의 LIT 카드. 단계 지도에서 interview와 plan은 체크되고 work가 켜져 있으며, task 2/4와 다음 줄 3. Update the changelog, 실행 중인 lit-executor와 lit-verifier 두 레인, start-work 스킬 알약, main 브랜치, 계획 파일, 픽셀 노을이 보입니다." /></p>

카드는 지금 단계, 계획의 다음 줄, 일하는 도우미를 보여 줍니다. 카드에서는 도우미를 lane이라고 부릅니다. `q`를 누르면 닫힙니다. 테두리가 있는 카드는
256색을 쓰는 64칸 이상의 어두운 터미널에서 나옵니다. 다른 터미널에서는 같은 내용이 글로 나오고, macOS Terminal.app도 처음에는 그렇습니다.
Muse 안에서는 `/lit-status`로 볼 수 있습니다. [카드 자세히 보기](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#상태-카드)

<p align="center"><sub>그림은 예시 프로젝트를 놓고 LitMuse 코드가 직접 그린 것입니다. 설치 질문은 실제 Muse 대신 테스트용 프로그램으로 찍었습니다.</sub></p>

## 이런 일도 합니다

- **계획의 약한 곳 찾기.** `lit crucible`은 계획이 어디서 무너지기 쉬운지 알려 줍니다. 작업이 시작된 뒤에는 `CONTINUE`, `FIX`, `STOP` 중 하나로 답합니다.
- **막연한 생각 정리하기.** `lit interview <아이디어>`는 목표가 분명해질 때까지 질문합니다.
- **모든 세션 한눈에 보기.** `lit now 자세히`는 세션을 모두 보드 하나에 모으고, 남은 일과 잊지 말 것을 보여 줍니다.
- **딱딱한 글 다듬기.** `lit humanize <파일>`은 한국어와 영어 글을 자연스럽게 고치고 사실은 그대로 둡니다.

[스킬 33개 모두 보기](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#들어-있는-것) ·
[더 많은 화면](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#더-많은-화면)

### 확장

문서, 그림, 3D 장면은 따로 설치하는 스킬 17개가 만듭니다. [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에서 가져오며 일곱 묶음으로
나뉩니다. `lit`을 붙여 발표자료를 부탁하면 Muse가 스킬을 설치할지 한 번 묻고, `y`라고 답하면 설치한 뒤 바로 만듭니다.

<p align="center"><img src="./docs/assets/parity/lit-pptx-deck.png" width="270" alt="lit-pptx로 만든 현황 발표자료. KPI 줄과 단계별 테스트 증가 막대 차트가 있습니다." /> <img src="./docs/assets/parity/pid-reactor-feed.webp" width="270" alt="기기를 실제 모양대로 그린 반응기 공급 계통 P&amp;ID. 원료 탱크 TK-101, 펌프 P-101, 가열기 E-101, 교반 반응기 R-101, 제어 밸브 TV-201과 LV-101, 안전 밸브 PSV-101, 범례와 표제란이 있습니다." /> <img src="./docs/assets/parity/3d-lab-rig.webp" width="270" alt="가스 하이드레이트 실험 장치를 실사처럼 렌더한 그림. 빨간 가스 실린더, 시린지 펌프와 가스 크로마토그래프, 유리 수조 속 뷰 셀이 놓인 실험대가 있고, 검은 호스 두 가닥으로 수조에 연결한 칠러가 있습니다." /><br /><sub><code>lit-pptx</code>로 만든 슬라이드, <code>lit-schematic</code>으로 그린 공정도, <code>3d-plant</code>가 그런 도면으로 만든 3D 렌더입니다. 뒤의 둘은 스킬 팩에 든 예시입니다.</sub></p>

| 묶음 | 만드는 것 |
| --- | --- |
| `decks` | 파워포인트 발표자료 |
| `documents` | 워드 보고서, 제안서, 원고 |
| `sheets` | 수식이 살아 있는 엑셀 파일 |
| `figures` | 다이어그램, 공정도(P&ID), 데이터 그래프 |
| `design` | 웹 화면, 다 만든 화면의 시각 검사 |
| `video-covers` | 짧은 영상과 README 커버 |
| `3dscenes` | 3D 모델, 장면, 웹 뷰어. 렌더링에 필요한 Blender는 직접 설치해야 합니다 |

`3dscenes`는 Muse가 먼저 권하지 않습니다. 설치할 때 확장에 예라고 답하거나
`npx @litfamily/litmuse@latest extensions install --family 3dscenes`를 실행하세요.
[직접 설치하기, 업데이트, 제거](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#확장)

## 알아 둘 한계

- **Muse는 여전히 틀릴 수 있습니다.** LitMuse는 테스트하고 보고하게 만들 뿐입니다. 결과를 쓰기 전에 보고를 읽어 보세요.
- **푸시를 막는 장치가 모든 것을 막지는 못합니다.** Muse가 혼자 계획을 해 나가는 동안 명령을 글로 읽고 판단합니다. 샌드박스가 아니라서, 프로젝트에
  원래 있던 스크립트가 하는 일까지는 막지 못합니다.
- **사본에 들어가지 않는 파일이 있습니다.** 5 MB가 넘는 파일, `node_modules`, `.env` 파일, 키 파일입니다. 500 MB나 파일 50,000개를 넘는 프로젝트에서는
  가장 큰 폴더도 빠집니다. 그 안의 변경은 되돌릴 수 없어서, 작업을 시작할 때와 보고서에서 폴더 이름을 알려 줍니다.
- **LitMuse의 말은 Muse가 옮겨 줍니다.** Muse는 훅이 쓴 글을 보여 주지 않아서, `lit now`의 답과 마지막 보고서는 Muse의 답변으로 나옵니다.
- **터미널에서 쓰도록 만들었습니다.** Muse 데스크톱 앱에서는 이름을 적어 부른 스킬이 열립니다. 앱에서 훅이 도는지는 아직 확인하지 않았습니다
  ([Muse 앱](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#muse-앱)).

## 점검, 업데이트, 제거

```bash
npx @litfamily/litmuse@latest doctor
```

문제가 없으면 `doctor`가 `LitMuse doctor: PASS`로 끝납니다. 훅이나 에이전트 옆에 `APPROVAL NEEDED`가 보이면 Muse가 아직 승인을 기다리는 것이고,
실행할 명령이 옆에 나옵니다. 새 릴리스를 받으려면 `npx @litfamily/litmuse@latest update`를 실행하고 Approvals에서 다시 `y`를 누르세요. LitMuse를
빼려면 `npx @litfamily/litmuse@latest uninstall`을 실행하세요. 계획과 프로젝트의 `.litmuse/` 폴더는 내 작업 기록이라 그대로 남습니다. 이상한 점이
있으면 [문제 해결](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#문제-해결)부터 보세요.

## 더 알아보기

| 문서 | 내용 |
| --- | --- |
| [참고 문서](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md) | 모든 설치 질문과 옵션, 카드, 긴 작업, 스킬과 명령과 설정 전체 |
| [훅](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#훅) | 훅 10개가 각각 하는 일 |
| [안전](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference_ko-KR.md#안전) | LitMuse가 쓰고, 백업하고, 거절하는 것 |
| [상태 막대 프리셋](./docs/hud-preset.md) | 카드와 어울리는 Muse 상태 막대 설정 (영어) |
| [릴리스 기록](./CHANGELOG.md) | 버전별로 바뀐 것 (영어) |

## LitFamily

LitMuse는 여덟 형제 중 하나입니다. LitFamily 제품은 저마다 자기 코딩 에이전트에 맞춰 만들었고 따로 움직이니, 쓰는 것 하나만
설치하면 됩니다. [LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode),
[LitGrok](https://github.com/wjgoarxiv/litgrok), LitMuse, [LitGravity](https://github.com/wjgoarxiv/litgravity), [LitPi](https://github.com/wjgoarxiv/litpi)(pi와 oh-my-pi용)가 있고,
[LitFamily 페이지](https://github.com/wjgoarxiv/litfamily)에서 나란히 볼 수 있습니다.

같은 프로젝트를 두 번 설명하는 수고를 LitMuse가 덜어 줬다면, GitHub 스타 하나가 다른 Muse Code 사용자가 이 프로젝트를 찾는 데 도움이 됩니다. 질문과
버그 신고는 [이슈 페이지](https://github.com/wjgoarxiv/litmuse/issues)에 남겨 주세요.

LitMuse는 [MIT 라이선스](./LICENSE)로 배포합니다(© LitMuse contributors). 독립 커뮤니티 프로젝트이며 Meta와 제휴하거나 Meta의 보증을
받은 프로젝트가 아닙니다. LitMuse와 LitFamily 이름, 로고, 마스코트 그림에는 [TRADEMARK.md](./TRADEMARK.md)가 적용됩니다.
