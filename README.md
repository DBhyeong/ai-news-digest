# ai-news-digest

![Node](https://img.shields.io/badge/Node-18+-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green.svg)
![deps](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![status](https://img.shields.io/badge/status-active-success.svg)

> 구독 중인 **RSS/Atom + Discourse** 피드를 한 번에 모아 키워드로 점수·태깅한 뒤 `YYYY-MM-DD_raw.md` 한 장으로 떨어뜨리는 on-demand AI 뉴스 수집기. **의존성 0개** — Node 18+의 내장 `fetch`만 씁니다.

매일 흩어진 뉴스레터·논문·커뮤니티·공식 블로그를 일일이 도느라 지치셨나요? `ai-news-digest`는 구독 소스를 한 번에 긁어 **읽을 거리 원본(raw)** 한 파일로 모아줍니다. 그리고 거기서 멈춥니다 — **무엇이 중요한지 추리고 요약하는 판단은 사람(또는 LLM)이** 합니다. 수집(결정론적)과 요약(판단)을 일부러 분리한 2단계 구조입니다.

---

## 왜 2단계인가 (수집 ≠ 요약)

도구가 "알아서 요약까지" 해주면 편하지만, 그 순간 **무엇을 버렸는지** 알 수 없게 됩니다. 그래서 이 도구는 역할을 둘로 쪼갭니다.

| 단계 | 하는 일 | 성격 | 산출물 |
|------|---------|------|--------|
| **1. 수집 (collect)** | 피드를 긁어 점수·태깅·정렬해 그대로 나열 | **결정론적 JS** (같은 입력 → 같은 출력) | `YYYY-MM-DD_raw.md` |
| **2. 요약 (digest)** | raw를 읽고 관심사로 추려 요약본 작성 | **판단** (사람 / LLM) | `YYYY-MM-DD.md` |

수집기는 **거르지 않습니다.** 점수로 정렬만 하고 원본 링크를 다 보여줍니다. 요약 단계가 의도적으로 분리돼 있어서 — **만드는 쪽(수집)과 검증·취사하는 쪽(요약)이 다른 주체**(maker ≠ checker)입니다. 수집이 점수를 후하게 매긴 항목이라도, 요약 단계에서 "이건 광고/중복/과장"이라며 떨어뜨릴 수 있습니다.

---

## 특징

- **의존성 0개** — `package.json`의 dependencies 비어 있음. Node 18+ 내장 `fetch`만 사용. `npm install` 없이 바로 실행.
- **두 종류 피드 정책**
  - **우선 소스(priority)** — 시간 제한 없이 **소스별 최신 N개를 전부** 노출. 매일 챙겨 보는 국내 소스(커뮤니티 Discourse, 해커뉴스형 RSS, 국내 AI 뉴스 RSS 등)에 적합.
  - **일반 소스(general)** — **최근 24시간** 항목 중 **관심 키워드에 매칭**되는 것만. 글로벌 뉴스레터·논문·커뮤니티·공식 블로그 RSS처럼 양이 많은 소스에 적합.
- **피드 격리 + 타임아웃** — 피드별로 독립 실행, 각 20초 타임아웃. **한 피드가 죽어도 전체는 멈추지 않고**, 실패는 결과에 '수집 실패'로 표시됩니다.
- **링크 dedupe** — 여러 소스에 같은 글이 떠도 URL 기준으로 한 번만.
- **키워드 점수 정렬** — 제목·요약을 `KEYWORDS`와 매칭해 점수화하고 높은 순으로 정렬, 매칭된 키워드는 태그로 부착.
- **인증·쿠키 미사용** — **공개 엔드포인트만** 호출. 로그인·토큰·쿠키 없음.
- **환경변수로 조정** — `DIGEST_HOURS`(일반 소스 시간창), `DIGEST_PRIORITY_PER`(우선 소스 소스별 개수)로 동작 변경.
- **구독 편집 = 배열 두 개** — `FEEDS`와 `KEYWORDS` 배열만 고치면 끝. 별도 설정 파일·DB 없음.

---

## 데모

> 아래는 콘솔 출력 **예시(더미)** 입니다. 실제 소스명·건수가 아닙니다.

```console
$ node digest.js

[ai-news-digest]  2026-06-23  (Node v18.x · deps:0)
  mode: priority(no time limit) + general(last 24h, keyword-matched)

  ── 우선 소스 (소스별 최신 N개 전부) ─────────────
  ✔ community-discourse      8 items
  ✔ hn-style-rss             10 items
  ✔ kr-ai-news-rss           6 items

  ── 일반 소스 (최근 24h · 키워드 매칭) ───────────
  ✔ global-newsletter        4 matched / 19 scanned
  ✔ papers-rss               7 matched / 51 scanned
  ✔ vendor-blog-rss          2 matched / 9 scanned
  ✖ flaky-feed-rss           수집 실패 (timeout 20s)
  ─────────────────────────────────────────────
  collected 47  →  deduped 41  (1 feed failed)
  top keywords: agent(11) · eval(7) · rag(5) · pricing(3)

  saved → ./digest/2026-06-23_raw.md
```

생성된 `raw.md`의 모양(더미):

```markdown
# AI News Raw — 2026-06-23

> 수집 전용. 판단/요약 없음. 점수 정렬 + 태그만 부착.

## 우선 소스
### community-discourse
- [예시 토픽 제목 A](https://example.com/t/123)  `#agent` `#eval`  · score 4
- [예시 토픽 제목 B](https://example.com/t/124)  `#rag`  · score 2
...

## 일반 소스 (최근 24h · 키워드 매칭)
- [예시 논문/뉴스레터 항목](https://example.org/post)  `#agent` `#pricing`  · score 5
...

## 수집 실패
- flaky-feed-rss  — timeout(20s)
```

---

## 설치

```bash
git clone https://github.com/DBhyeong/ai-news-digest.git
cd ai-news-digest

# 설치할 게 없습니다. (의존성 0개)
node --version    # v18 이상인지만 확인
node digest.js
```

요구사항: **Node.js 18+** (내장 `fetch`/`AbortController` 사용). 그 외 패키지 없음.

---

## 사용법

```bash
# 기본 실행 → ./digest/YYYY-MM-DD_raw.md 생성
node digest.js

# 일반 소스 시간창을 48시간으로 (기본 24)
DIGEST_HOURS=48 node digest.js

# 우선 소스 소스별 노출 개수를 15개로 (기본값은 코드 상단 참고)
DIGEST_PRIORITY_PER=15 node digest.js

# 둘 다 지정
DIGEST_HOURS=12 DIGEST_PRIORITY_PER=5 node digest.js
```

> Windows PowerShell에서는 `$env:DIGEST_HOURS=48; node digest.js` 형식으로 환경변수를 지정하세요.

| 환경변수 | 설명 | 적용 대상 |
|----------|------|-----------|
| `DIGEST_HOURS` | 일반 소스에서 "최근 N시간" 윈도우 | general 피드 |
| `DIGEST_PRIORITY_PER` | 우선 소스에서 소스별로 노출할 최신 개수 | priority 피드 |

### 구독 편집

설정 파일도, DB도 없습니다. 스크립트 상단의 배열 두 개만 고치세요.

```js
// digest.js 상단

const FEEDS = [
  // tier: "priority" → 시간 제한 없이 소스별 최신 N개 전부
  { name: "community-discourse", url: "https://example.com/latest.json", tier: "priority", type: "discourse" },
  { name: "kr-ai-news-rss",      url: "https://example.com/feed.xml",    tier: "priority", type: "rss" },

  // tier: "general" → 최근 DIGEST_HOURS 시간 + 키워드 매칭
  { name: "papers-rss",          url: "https://example.org/papers.atom", tier: "general",  type: "rss" },
  { name: "vendor-blog-rss",     url: "https://example.org/blog/rss",    tier: "general",  type: "rss" },
];

// 매칭 키워드(점수·태그용). 본인 관심사로 자유롭게 교체.
const KEYWORDS = ["agent", "eval", "rag", "pricing", "오픈소스", "벤치마크"];
```

`type`은 `rss`(RSS/Atom XML) 또는 `discourse`(Discourse `/latest.json`류 JSON)를 지원합니다.

---

## 동작 흐름

```
                ┌──────────────── FEEDS[] ────────────────┐
                │                                          │
        tier:"priority"                            tier:"general"
                │                                          │
       per-feed fetch (20s timeout, 격리)        per-feed fetch (20s timeout, 격리)
                │                                          │
       parse (rss | discourse)                    parse (rss | discourse)
                │                                          │
   소스별 최신 N개 전부 (시간제한 X)          최근 DIGEST_HOURS h + KEYWORDS 매칭
                │                                          │
                └──────────────┬───────────────────────────┘
                               ▼
                  keyword scoring + tagging
                               ▼
                     link dedupe (URL 기준)
                               ▼
                   score 순 정렬 + 실패 피드 보고
                               ▼
                  ./digest/YYYY-MM-DD_raw.md   ← 1단계 끝(결정론적)

           ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
           사람 / LLM 이 raw를 읽고 취사·요약
                               ▼
                  ./digest/YYYY-MM-DD.md       ← 2단계(판단 = checker)
```

핵심은 **per-feed 격리**입니다. 각 피드의 fetch는 독립된 작업으로 돌고 20초 `AbortController` 타임아웃이 걸려 있어서, 느리거나 죽은 피드 하나가 전체 실행을 끌고 내려가지 않습니다. 실패한 피드는 던져지는 대신 결과의 '수집 실패' 섹션에 기록됩니다.

---

## 파일 구조

```
ai-news-digest/
├── digest.js          # 단일 파일. FEEDS / KEYWORDS / 수집 로직 전부
├── digest/
│   ├── 2026-06-23_raw.md   # 1단계: 수집 원본(자동 생성)
│   └── 2026-06-23.md       # 2단계: 사람/LLM 요약본(직접 작성)
├── package.json       # dependencies: {} (비어 있음)
└── README.md
```

---

## (선택) 요약 단계와 팩트체크 워크플로 연결

`raw.md`는 그 자체로 "오늘의 읽을 거리 목록"으로 충분하지만, 2단계 요약을 자동화하고 싶다면 **적대적 팩트체크** 워크플로와 이어 붙일 수 있습니다.

- raw의 각 항목 본문을 **1차 출처에서 직접 fetch**해서 읽고,
- 여러 에이전트가 **서로의 요약을 검증**(특히 과장·낚시성 제목·근거 없는 수치를 적발)한 뒤,
- 검증을 통과한 것만 `YYYY-MM-DD.md`로 정리.

여기서도 **maker ≠ checker** 원칙이 그대로 적용됩니다 — 요약을 쓰는 에이전트와 그것을 검증하는 에이전트를 분리해, 한쪽이 만든 주장을 다른 쪽이 1차 출처로 깨려고 시도합니다. (이 연결은 선택이며, 수집기 자체는 외부 LLM 호출 없이 단독으로 동작합니다.)

---

## ⚠️ 책임 있는 사용

이 도구는 **본인이 이미 구독·열람하는 공개 피드를 한 곳에 모으는** 개인용 리더입니다. 사용 전 확인하세요.

- **공개 피드만** — RSS/Atom·Discourse `/latest.json`처럼 사이트가 공개적으로 제공하는 엔드포인트만 호출합니다. 비공개·로그인 영역은 대상이 아닙니다.
- **인증·쿠키 미사용** — 토큰·쿠키·자격증명을 일절 쓰지 않습니다. 인증이 필요한 소스는 애초에 추가하지 마세요.
- **robots.txt / 약관 / 레이트리밋 준수** — 각 사이트의 `robots.txt`와 이용약관·피드 정책을 확인하세요. on-demand 도구이니 **필요할 때만** 실행하고, 짧은 간격의 반복 실행으로 소스를 두드리지 마세요. 자동 수집을 제한하는 곳이라면 따르세요.
- **저작권** — 수집·요약 결과를 재배포할 때는 출처를 밝히고 원문 저작권을 존중하세요. 본문 전문이 아니라 **링크 + 짧은 메타데이터** 위주로 다루는 것이 안전합니다.
- **책임 한계** — 본 도구 사용으로 발생하는 약관 위반·차단·법적 책임은 사용자 본인에게 있습니다.

---

## 관련 글 · 영상

- 블로그: 수집과 요약을 왜 분리했나 — maker ≠ checker 뉴스 다이제스트 만들기 (placeholder) — https://dataanalytics.tistory.com
- 블로그: 의존성 0개로 Node 내장 fetch만 써서 RSS 수집기 만들기 (placeholder)
- 영상: ai-news-digest 셋업 데모 (placeholder)

### 함께 보면 좋은 리포지토리

- [related_kws](https://github.com/DBhyeong/related_kws) — 멀티엔진 연관·자동완성 키워드 수집기 (마케팅 리서치)
- [python-automation-100](https://github.com/DBhyeong/python-automation-100) — 파이썬 실무 자동화 레시피 100선
- [dart-xbrl-parser](https://github.com/DBhyeong/dart-xbrl-parser) — DART 공시 XBRL 재무데이터 파서
- [game-data-recipes](https://github.com/DBhyeong/game-data-recipes) — 게임 지표(DAU/Retention/ARPPU) 분석 레시피
- [sql-data-recipes](https://github.com/DBhyeong/sql-data-recipes) — 실무 SQL 데이터 분석 레시피

---

## 만든 사람

**김형민 (Kim Hyeongmin)** — AI 시대에 '도메인'을 가진 데이터 분석가 / 디지털 마케터 12년차. 게임 · 이커머스 · 회계 도메인을 직접 코드로 분석합니다. AI 시대일수록 **도메인 지식 + 자동화 실행력**이 무기라고 믿고, 그래서 도구도 "알아서 다 해주는 블랙박스"보다 **수집과 판단을 분리한 투명한 파이프라인**을 선호합니다.

- GitHub: [@DBhyeong](https://github.com/DBhyeong)
- Blog: https://dataanalytics.tistory.com

---

## License

[MIT](./LICENSE) © Kim Hyeongmin
