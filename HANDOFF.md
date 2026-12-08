# HANDOFF — LLM 학습 앱 (듀오링고형 모바일 웹)

> 이 문서만 읽고 작업을 이어받을 수 있도록 쓴다. Claude Code ↔ Codex가 번갈아 작업한다.
> 마지막 갱신: 2026-11-24 (Claude Code)

## 1. 프로젝트 개요와 목표

LLM 실전 지식(프롬프트 엔지니어링, 바이브코딩, Agent Skills, RAG·MCP·에이전트, 웹 제작, 소프트웨어 딥테크)을 **휴대폰에서 날짜에 묶이지 않고** 배우는 **듀오링고 스타일 모바일 웹 앱**을 만든다. 학습 진도·복습·카드를 앱이 관리한다. 코스는 **대주제 → 챕터 → 레슨**으로 나눈다(날짜·주차 표현 없음).

## 2. 사용자 요구사항 (원문 의도 그대로)

1. LLM 공부 자료: 스킬, 에이전트, 멋진 웹 만들기, 프롬프트 엔지니어링 등 전문 영역까지. Anthropic·OpenAI·GitHub·유명 연구·유튜브 설명을 참고해 효율적으로 학습할 수 있게.
2. 학습자 설정
   - 수준: 파이썬 기초 문법 공부함, LLM 코딩으로 서비스 배포까지 경험
   - 쓰는 도구: Claude, Python, VS Code, ChatGPT, Gemini, Codex, Claude Code
   - 학습 시간: **하루 30분**
   - 중점: 프롬프트 엔지니어링, 소프트웨어 딥테크 관련 폭넓은 지식, 최신 스킬 트렌드, 바이브코딩 잡지식
3. **주로 모바일 웹으로 학습**한다.
4. **듀오링고처럼** 만든다.
5. **학습관리도 해준다.**

### 요구사항 해석 (사용자가 직접 말하지 않았지만 위에서 끌어낸 것 — 바꾸면 이유를 적을 것)
- "듀오링고처럼" → 경로(path)형 유닛 지도, 짧은 레슨(5~8 문제), 즉시 정답 피드백, XP, 연속 학습일(streak), 하트/재도전, 일일 목표, 축하 화면.
- "학습관리" → 진도 저장, 오늘 할 레슨 자동 안내, 틀린 문제 복습 큐(간격 반복), 주간 기록, 잡지식 카드 모음.
- "하루 30분" → 챕터 하나 = 레슨 3개(각 8~10분), 약 30분. 대주제 14개 × 챕터 5개 (`학습계획안.md` 참고).
- 사용자 요청(v0.4.0): "day 형식이 아니라 대주제와 챕터로만. 진도는 있되 날짜에 얽매이지 않게" → 하루 목표·연속 학습일·28일 달력을 없앴다. 내부 데이터 이름(`weeks`, `days`, 레슨 id `wNNdXlY`)은 진도 키라서 그대로 두고 화면 표시만 `u01/ch1/01`처럼 바꿨다.
- 콘텐츠의 사실(모델명·기능·가격)은 공식 문서로 확인하고 레슨마다 출처 링크를 단다.

## 3. 기술 방향

- **형태: 웹 배포형**, Cloudflare Worker(https://aist.gudaling.dev)로 배포한다(처음엔 GitHub Pages였고, 지금 Pages는 옛 주소 안내용). 로컬 실행 파일·바로가기·앱 내 업데이트·zip은 만들지 않는다.
- **UI: 다크 터미널형(사용자 선택 B안)**. 사용자 요청: "듀오링고식 배치 말고 코드처럼 배치, 직관적이지만 터미널 보는 것처럼". 그래서 홈은 `$ status` 출력, `$ tree course/` 파일 트리, 레슨은 `$ cat …md` 화면, 결과는 `exit code 0` 화면으로 꾸몄다. 레슨 흐름(짧은 레슨, 즉시 채점, 틀린 문제 다시 풀기, XP, 연속 학습일, 카드)은 듀오링고식 그대로 둔다.
- **진도 저장: 이 기기 브라우저의 localStorage**(`llmstudy.v1`). 서버가 없다. 기기를 바꿀 때는 stats 탭의 백업 코드(base64 JSON)로 옮긴다.
- **스택**: 빌드 도구·프레임워크 없는 바닐라 JS. 콘텐츠는 JSON 대신 JS 파일(`registerWeek({...})`)로 만들었다. 그래야 fetch 없이 `file://`에서도 열린다.
- **구조**
  ```
  docs/                  # GitHub Pages 루트
  ├── index.html         # CSP 메타 포함, 스크립트 로드 순서: course → w01 → store → app
  ├── css/app.css
  ├── js/store.js        # 진도·연속 학습일·복습 상자(1→2→4→7→15일)·백업. 불러온 값은 sanitize로 검사
  ├── js/app.js          # 해시 라우터: #/ (홈) · #/lesson/<id> · #/review · #/cards · #/stats
  ├── content/course.js  # 14주 목록 + registerWeek()
  ├── content/w01.js     # 대주제 01, 15레슨(챕터 5 × 3), 문제 44개, 카드 7장
  ├── content/w02.js     # 대주제 02 프롬프트 기본 15레슨
  ├── content/w03.js     # 대주제 03 프롬프트 심화 15레슨, 템플릿 15개, 문제 46개, 카드 7장
  ├── manifest.webmanifest, icon.svg, icon-180/192/512.png
  └── version.json
  ```
- **레슨 데이터 형식**: `{id, title, minutes, cards:[{id, kind:"core"|"tip", title, body}], steps:[…]}`
  - `learn`: `{md, src, try?}`. md는 `###`, `-`, `>`, 코드 블록, `**굵게**`, `` `코드` ``, `[글](https://…)`만 지원한다.
  - `mcq`: `{q, choices, answer(원래 인덱스), explain}`. 보기는 화면에서 섞어서 보여 준다.
  - `ox`: `{q, answer:boolean, explain}`
  - `order`: `{q, items(정답 순서대로), explain}`
- **규칙**
  - 레슨은 순서대로 열린다. 하루 목표는 없다. 끝내면 바로 다음 레슨으로 이어 갈 수 있다.
  - 틀린 문제는 같은 레슨 끝에서 다시 나오고, 다음 날 복습 목록에 들어간다.
  - practice(무작위 연습)는 복습 일정을 바꾸지 않는다.
- **버전**: `docs/version.json`과 `COURSE.version`(stats 화면 맨 아래에 표시)을 함께 올린다.

## 4. 구현 계획 / 다음 대주제 추가 방법

1. `docs/content/wNN.js`를 `w01.js`와 같은 형식으로 쓴다. 기준은 `LLM_학습자료_생성_프롬프트.md`와 `학습계획안.md`다. 출처는 공식 문서로 확인하고 확인일을 적는다.
2. `index.html`에 `<script src="content/wNN.js?v=X.Y.Z">`를 마지막 대주제 스크립트 다음 줄에 넣는다. 배포할 때마다 모든 `?v=` 값, `COURSE.version`, `version.json`을 함께 올린다(휴대폰 캐시 무효화).
3. 레슨 id는 `wNNdXlY` 형식을 쓰고 기존 id는 절대 바꾸지 않는다(진도 키이기 때문).
4. 브라우저 콘솔에서 콘텐츠 검사를 돌린다(mcq 정답 인덱스 범위, ox는 boolean, id 중복 없음).
5. 375×812 화면에서 레슨 하나를 끝까지 풀어 본다.

## 5. 제약 조건

- 개인정보·비밀값을 코드와 콘텐츠에 넣지 않는다. API 키도 외부 요청도 없다.
- 화면에 넣는 모든 문자열은 `esc()`를 거친다. 링크는 https만 허용하고 `rel="noopener noreferrer"`를 붙인다. 인라인 `style=""`은 CSP에 막히므로 스타일은 JS의 `el.style`이나 클래스로만 준다.
- 코드 수정을 보고할 때마다 보안 점검 결과와 이 문서에서 갱신한 부분을 한 줄로 적는다.
- 같은 기능을 여러 화면에 반복해서 두지 않는다. 진도는 홈 트리와 stats에만, 복습 진입점은 review 탭(홈에는 링크만)에 둔다.
- 모바일 우선: 터치 영역 44px 이상, 하단 고정 버튼, safe-area 대응.
- 원문을 길게 옮기지 않는다. 요약하고 출처 링크를 단다.
- 클래스 이름 `.lesson`은 레슨 플레이어 전용이다. 트리 행은 `.lsn`을 쓴다(이름이 겹쳐 생긴 버그가 있었음).

## 6. 현재 상태 (v0.2.0)

- 배포됨
  - 저장소: https://github.com/tutleblue/llm-study (main 브랜치 `/docs`)
  - 앱 주소: https://llmstudy.gudaling.dev (옛 주소 https://tutleblue.github.io/llm-study/ 는 자동 이동)
  - gh CLI에는 계정 이름이 `jykim5215`로 표시되지만 실제 GitHub 로그인은 `tutleblue`다(같은 계정).
- 콘텐츠
  - 대주제 01 LLM 동작 원리, 대주제 02 프롬프트 엔지니어링 기본: 각 15레슨
  - 대주제 02 출처 확인(2026-11-24): Claude Prompting best practices, OpenAI developers 문서(prompt engineering, reasoning best practices), Google AI Studio prompting strategies, CoT·Zero-shot CoT·Self-Consistency 논문
  - 반영한 최신 사항
    - Claude 4.6 이후는 prefill을 지원하지 않는다.
    - 추론 모델에는 수동 CoT보다 내장 thinking을 쓴다.
    - 최신 모델은 지시를 말 그대로 따른다.
- v0.2.0에서 바뀐 점
  - 다음 레슨이 있는 대주제를 홈 트리에서 자동으로 펼친다.
  - 자산 URL에 `?v=` 캐시 무효화를 붙였다.
- 검증: 대주제 02 15레슨 전체를 정답으로 자동 풀이해 결과 화면까지 갔고, 375×812 화면을 확인했다.
- 새 지침(2026-11-24): `LLM_학습자료_추가프롬프트_실전편.md` (사용자 기록 분석이 들어 있어 **로컬 전용**, 저장소에 올리지 않음)
  - 대주제 02부터 모든 레슨을 실전형으로 만든다: 상황 → 나쁜 채팅 → 망가진 결과 화면 → 고친 채팅 → 복사 템플릿.
  - 앱에 새 스텝 `chat`·`screen`·`template`·`fix`를 추가해야 한다(지침 4절·8절).
  - 레슨 소재는 사용자 실제 사용 기록에서 뽑은 실패 패턴 P1~P15(지침 2절)를 쓴다.
- v0.5.0 (2026-11-25): 대주제 03 프롬프트 엔지니어링 심화 15레슨
  - 챕터: 매번 설명하지 않기(P6) / 내 서비스의 시스템 프롬프트(캐싱, P15) / 양식 그대로 받기(P8, CSV 인코딩, structured outputs) / 근거와 품질(P13, 컨텍스트 엔지니어링) / 안전과 내 키트(P15, 프롬프트 인젝션)
  - 사실 확인(2026-11-25): structured outputs 정식(`output_config.format`), 4.6+ prefill 불가, 프롬프트 캐싱(5분/1시간, 최소 길이 모델별, 자동 캐싱), CLAUDE.md 위치(`#` 단축키 없음), AGENTS.md, Reduce hallucinations, OWASP LLM Top 10 2025(LLM01·LLM07), Claude Code `Read(./.env)` 거부 규칙
  - 검증: 콘텐츠 검사(강조·issue·정답 범위·템플릿) 통과, 15레슨 자동 풀이, 375px 가로 넘침 없음
- v0.4.0 (2026-11-24): 대주제·챕터 구성
  - 홈 트리 `u01/ 제목` → `ch1/ 챕터` → 레슨, 레슨 경로 `u01/ch1/01`
  - 하루 목표·연속 학습일·28일 달력 제거. 홈과 결과 화면은 전체 진도(완료/전체)를 보여 주고, 레슨을 끝내면 늘 "다음 레슨 →"이 나온다
  - 콘텐츠의 "N주차·N일차·이번 주·오늘" 표현을 대주제·챕터 이름으로 바꿨다
- v0.3.0 (2026-11-24, 배포 완료)
  - 새 스텝 `chat`·`screen`·`template`와 문제 `fix` 구현 (`app.js`의 `displayHtml`, `chatHtml`, `screenHtml`, `tplHtml`)
  - 템플릿 스텝의 `card`는 cards 탭 '템플릿' 필터에 모이고, 복사 버튼이 있다
  - 복사는 클립보드 API를 먼저 쓰고, 막히면 `execCommand` 방식으로 한 번 더 시도한다
  - 대주제 02 15레슨을 실전형으로 다시 썼다(레슨 id 유지, 템플릿 12개)
- 검증
  - 콘텐츠 검사 통과: 강조 구절이 본문에 있는지, issue id 대응, 정답 범위, 실전 레슨마다 템플릿이 있는지
  - 대주제 02 15레슨을 끝까지 자동 풀이했다
  - 375×812에서 채팅·문서 목업·데스크톱 목업·템플릿·fix·cards 필터 화면을 확인했다
  - 실제 클릭으로 복사가 되는 것을 확인했다
- 다음 할 일
  1. 대주제 04(평가)를 실전편 지침대로 쓴다(P2 "고쳤다는데", P1 검증, P13 검수 기준)

## 주소 변경 aist.gudaling.dev + 디자인 점검 (v0.7.0, 2026-12-08)

- **현재 주소**: https://aist.gudaling.dev (Worker `llm-study`의 커스텀 도메인. `wrangler.jsonc`의 routes)
- **옛 주소 2개**: `llmstudy.gudaling.dev`(같은 Worker에 남겨 둠), `tutleblue.github.io/llm-study`(GitHub Pages, main의 docs/)
  - 옛 주소에서는 `sync.js`가 `window.MOVED`를 만들고, `app.js`의 `renderMoved`가 "주소가 바뀌었어요 + 새 주소 + 이동 버튼"을 보여 준 뒤 8초 뒤 자동 이동한다.
  - 넘기는 값: `#/move/<동기화키 또는 ->/<백업코드 또는 ->`. 새 주소는 키를 그대로 쓰고(서버 진도 이어짐), 백업코드는 `#/import/`로 합친다. 해시는 바로 지운다.
  - 저장 공간은 주소(출처)마다 따로라서 HTTP 301로 보내면 옛 진도를 읽을 수 없다. 그래서 옛 주소를 지우거나 리디렉트로 바꾸지 않는다.
- **디자인 점검(Apple HIG 기준) 반영**
  - 대비: `--dimmer` #6e7681 → #848d97 (배경 4.12 → 5.62:1, 패널 3.77 → 5.14:1), 진도 막대 빈칸 #3d444d → #545d68, 잠긴 카드·비활성 보기는 투명도 대신 색으로
  - 최소 글자 크기 10~11.5px → 11~12px, `prefers-contrast: more` 대응, 키보드 포커스 표시
  - 화면 읽기: 트리 선 문자·진도 막대는 숨기고, 레슨 상태를 "완료/다음 레슨/잠김"으로 읽어 준다. 현재 탭에 `aria-current`
  - 제목 줄의 신호등 점(창 버튼 흉내) 제거, "진도 모두 지우기"는 채운 빨강 대신 테두리 버튼

## 서버 이전과 진도 저장 (v0.6.0, 2026-11-30)

- **주소**: https://llmstudy.gudaling.dev (v0.7.0부터 옛 주소, 위 절 참고)
  - Cloudflare Worker `llm-study`가 맡는다. 커스텀 도메인이고, gudaling.dev 존은 jykim5215 Cloudflare 계정에 있다.
  - 옛 주소 `tutleblue.github.io/llm-study`는 `docs/js/sync.js`가 새 주소로 보낸다. 이때 진도를 `#/import/<백업코드>` 해시에 담아 넘기고, 받은 쪽은 기존 진도와 합친다. 해시는 서버로 전송되지 않는다.
- **구성**
  - `wrangler.jsonc`: 정적 자산은 `docs/`, `/api/*`만 Worker 코드가 처리한다(`run_worker_first`).
  - `server/worker.js`: 진도 API
  - `server/migrations/0001_progress.sql`: D1 테이블
  - D1 데이터베이스 `llm-study-db`(id a1343127-881d-43f9-90cd-8b5f1e6bdab5)
  - `docs/_headers`: CSP·X-Frame-Options 등 보안 헤더
- **API** (`/api/progress`)
  - GET 200 `{data, rev}` / 404
  - PUT `{data, baseRev}` 200 `{rev}` / 409 `{data, rev}`(다른 기기가 먼저 저장함)
  - DELETE 204
  - 다른 출처(Origin)에서 온 요청은 403, 키가 없거나 형식이 틀리면 401, 본문이 512KB를 넘으면 413
- **인증: 동기화 키**
  - 각 기기가 base32 24자(120비트) 키를 만들어 `Authorization: Bearer`로 보낸다.
  - 서버는 `SHA-256("llmstudy:"+키)`만 저장하고 키 원문은 저장하지 않는다.
  - 다른 기기에서 이어 하려면 stats 탭의 "다른 기기의 진도 이어받기"에 키를 입력한다. 그러면 두 기기의 진도가 합쳐진다.
- **합치기** (`Store.merge`)
  - 레슨 완료(done): 최고 정답률은 큰 값, 날짜는 최신
  - 복습(review): 다음 복습일이 늦은 쪽
  - 카드: 합집합
  - XP·학습시간: `dev[기기ID]`에 기기별로 세고 합계를 다시 계산한다(동시에 공부해도 덜 세지 않음). 기기별 기록이 없던 옛 데이터는 `legacy` 칸에 넣는다.
- **오프라인**: 기기에 저장해 두었다가 온라인이 되면 올린다. 화면을 떠날 때는 keepalive로 올린다.
- **배포**: `npx wrangler deploy`(정적+API 한 번에). DB 스키마가 바뀌면 `npx wrangler d1 migrations apply llm-study-db --remote`.
- **로컬 시험**: `.claude/launch.json`의 `llm-study-worker`(wrangler dev, 포트 8788). `localhost`와 `127.0.0.1`은 출처가 달라 저장 공간이 따로라서 두 기기처럼 시험할 수 있다.
- **확인한 것**
  - 로컬: 연결, 동시 저장 충돌, XP 합산(25 → 40), 옛 주소 이사
  - 운영: API 왕복(200·409·204), 보안 헤더
- 참고: gudaling.dev 존의 Cloudflare Web Analytics 비콘 스크립트는 CSP에 막혀 실행되지 않는다(앱 동작과 무관).
