# GitHub + Vercel 운영

Node.js 22.x · React + TypeScript + Vite · Vercel Functions · 기존 Supabase DB.

## 실행과 검증

```sh
npm ci
npm run dev
npm test
npm run build
```

로컬 주소는 http://localhost:3000 입니다. Vite 개발 서버에도 같은 API 중계가 붙어 있어 학교 목록·순위·경기 시작이 실제 서버와 연결됩니다. `npm run build`는 최신 소스 다운로드 ZIP도 자동 생성합니다.

## Vercel 자동 배포

1. 이 폴더 전체를 자신의 GitHub 저장소 기본 브랜치 `main`에 올립니다.
2. Vercel → Add New Project → Import Git Repository에서 해당 저장소를 선택합니다.
3. Framework는 Vite, Root Directory는 저장소 최상위입니다. 빌드 명령과 출력 폴더는 `vercel.json`에 있습니다.
4. Deploy 후 Production URL에서 학교 순위·게임 시작·점수 저장을 확인합니다.
5. 연결된 `main`에 push하면 Vercel이 다시 배포합니다. GitHub Actions는 별도로 테스트와 빌드를 검사합니다.

현재 DB를 그대로 사용하는 데 추가 환경변수는 필요하지 않습니다. GitHub/Vercel에 Supabase 서비스 키를 넣지 마세요. 프로덕션과 Vercel Preview 모두 `/api/gr`를 사용하므로 도메인별 CORS 수정이 필요 없습니다.

## 데이터와 백엔드

학교 공동 점수·경기는 사용자 Supabase 프로젝트 `fwgawwwkllcqftxbnkaf`에 있습니다. 주소를 옮겨도 같은 DB를 사용합니다. 개인 최고점수와 학교 선택은 브라우저 주소별 저장소이므로 새 도메인에는 자동으로 복사되지 않습니다.

프론트엔드는 Vercel이 배포하고, 점수 검증 코드는 Supabase Edge Function이 실행합니다. **게임 규칙(`src/engine.ts`)을 바꾸면 서버 사본과 검증 코드도 함께 수정하고 배포해야 합니다.**

```sh
supabase login
supabase functions deploy gr-api --project-ref fwgawwwkllcqftxbnkaf
```

`supabase/config.toml`은 기존 익명 토큰 인증에 맞춰 JWT 검사 설정을 보존합니다. 기존 DB에는 이미 migration이 적용되어 있습니다. 서버 규칙을 올릴 때 초기 migration이나 학교 데이터를 다시 만들지 마세요.

## 소스 구성

- `src/`: 게임, 랭킹 로비, 학교 선택, 그래픽과 음악
- `api/gr.js`, `server/gr-proxy.js`: Vercel API 중계와 요청 크기/형식 검사
- `vite.config.ts`: 로컬 API 중계
- `vercel.json`: Vercel 빌드·함수 설정
- `.github/workflows/ci.yml`: push/PR 테스트와 빌드
- `supabase/functions/gr-api/`: 서버 점수 검증
- `supabase/migrations/`: DB 스키마와 읽기 정책
- `scripts/`: 데이터 갱신·검증·소스 ZIP 생성

이전 호스팅의 식별 파일, Git 인증정보, 비밀키, 실행 환경 파일은 이 저장소에 포함하지 않습니다.

---

# GR CLICK — 그린 레드 클릭
React + TypeScript + Vite / Supabase PostgreSQL + Edge Functions.

## 현재 동작
- 첫 화면은 시상대와 점수 순위표입니다. 전국/동네와 전체/초/중/고 필터는 각각 한 곳에만 표시합니다. 학교 선택은 우리 학교 카드 한 곳, 게임 시작은 하단 고정 버튼입니다. 경쟁 지표는 점수이며 클릭 수 통계는 로비에 표시하지 않습니다.
- 학교 이름을 누르면 점수 비교, 별을 누르면 관심 학교 저장(최대 6개). 순위는 30초마다 갱신됩니다.
- 게임은 전체 화면에서 열립니다. 일시정지는 시간·함정·입력·음악을 함께 멈추며, 계속하기 또는 게임 나가기로 이어집니다. 중도 퇴장 점수는 저장하지 않습니다. 결과 화면에서 한 판 더 하기 또는 메인으로 이동합니다.
- 공식 목록에서 시·도 → 시·군·구 → 학교급 → 학교를 선택하면 바로 시작합니다. 수기 학교 등록, 회원가입, 닉네임 입력은 없습니다.
- 학교 선택은 이 브라우저에 저장합니다. 학교 변경은 경기 종료 후 가능합니다. 실제 재학생 인증은 없습니다.
- 60초 경기, 초록 목표 2개, 움직이는 라이벌 함정, 콤보·남은 하트 보너스.
- 학교 점수와 네 그룹 순위: 동네 같은 학교급 / 동네 초중고 / 전국 같은 학교급 / 전국 초중고.
- 주간 순위는 한국시간 월요일 00시에 새 주로 전환됩니다. 경기를 시작한 주에 점수를 반영합니다. 동점은 공동 순위, 0점 학교는 미참여 표시.
- 익명 기기 토큰으로 경기를 식별합니다. 브라우저 데이터를 지우거나 기기를 바꾸면 개인 기록 연결은 보장되지 않습니다. 개인 순위는 없습니다.

## 학교 데이터
공공데이터포털 [전국초중등학교위치표준데이터](https://www.data.go.kr/data/15021148/standard.do), 기준일 2026-10-01, 2026-12-06 내려받음.
원본 전체 **12,004개교**: 초등 6,286 / 중등 3,316 / 고등 2,402. 원본 모든 행이 운영 학교입니다. 총 행 수·중복 ID·주소·행정구역을 검증했습니다.
`data/schools.json.gz`는 이 기준일의 전체 목록을 손실 없이 압축한 원본입니다. 빌드 전 자동으로 `public/schools.json`을 복원합니다. 기준일 이후 신설·폐교·명칭 변경은 원본 갱신이 필요합니다. 제공 데이터의 행정구역 명칭을 그대로 사용합니다. 일반시의 행정구는 시 단위로 묶고, 광역시 자치구·군은 각각 구·군으로 묶습니다. 세종은 세종시로 묶습니다.
`data/school-source.json`에 출처·기준일·원본 SHA-256을 보관합니다. 갱신은 `python3 scripts/fetch-schools.py`로 내려받고 검토한 뒤 DB에 별도 동기화합니다. 기존 점수가 있는 학교의 코드는 보존하세요.

## 로컬 실행
Node.js 20 이상에서 `npm ci`, `npm run dev`. `npm run build` 결과는 `dist/`.
브라우저는 같은 주소의 `/api/gr`로 요청하며, `api/gr.js`와 `server/gr-proxy.js`가 기존 Supabase Edge Function으로 전달합니다. publishable key는 공개키입니다. 서비스 키는 Supabase 환경변수에만 있습니다.

## 소스 구조
- `src/engine.ts`: 결정적 시드, 목표·함정·점수 규칙 (Edge Function 사본과 동일해야 함)
- `src/main.tsx`: 경기 진행·입력 기록·제출·효과음
- `src/Schools.tsx`: 공식 학교 선택
- `src/Lobby.tsx`, `src/lobby.css`: 주간 리그 로비·학교 비교·관심 목록
- `src/api.ts`: 익명 경기 API 클라이언트
- `src/style.css`: 화면·반응형·효과
- `supabase/functions/gr-api/`: 익명 토큰 확인, 경기 시작, 서버 재생 검증, 점수 제출
- `supabase/migrations/`: 스키마·RLS·원자적 점수 적립·순위 함수
- `public/schools.json`: 공식 전체 학교 목록

## DB와 서버 배포
사용자 Supabase 조직에 GR CLICK 전용 프로젝트 `fwgawwwkllcqftxbnkaf`를 만들었습니다. 기존 jobfitax-analytics는 사용하지 않습니다.
학교 목록·학교 집계는 공개 읽기만 허용합니다. 참가자 토큰 해시·경기 기록은 브라우저에서 읽고 쓸 수 없습니다. 쓰기는 Edge Function의 서버 권한만 사용합니다.
Edge Function은 `verify_jwt=false`이며 직접 발급한 256비트 익명 토큰의 해시로 경기 소유권을 확인합니다. 사용자에게 ChatGPT/Supabase 로그인은 요구하지 않습니다. 시작·검증·적립은 서버에서 수행하며, 서비스 비밀키는 Supabase가 제공하는 서버 환경변수에서만 읽습니다.
동일 경기 중복 제출은 한 번만 적립합니다. 경기 시간·좌표·입력 속도·시드와 입력 기록으로 재계산한 점수를 검증하고, 경기 시작 때 학교를 고정합니다. 요청 횟수 제한도 있습니다. 이 방식이 고급 봇·다중 기기·허위 학교 선택을 완전히 막지는 않습니다. 대규모 대회 전에는 운영 감시와 추가 부정 참여 방지를 보강하세요.
로그인 없이 학교만 고르는 열린 대항전입니다. 학교는 개인의 소속 인증이 아닙니다. 원시 IP 대신 서버 비밀값으로 해시한 값만 요청 제한에 사용합니다.

데이터베이스 대시보드: https://supabase.com/dashboard/project/fwgawwwkllcqftxbnkaf

## 모바일 경기 화면과 음악
모바일과 PC에서 경기 시작/재도전 시 경기장을 100dvh 고정 화면으로 열고 페이지 스크롤을 잠급니다. 결과에서 순위 보기로 돌아갑니다. 첫 650ms는 READY 보호이며, 12px 이상 이동한 스와이프와 500ms 이상 길게 누르기는 입력으로 세지 않습니다. 음악은 직접 만든 128BPM 8마디 신스 루프(Web Audio)로, 효과음과 별도로 끌 수 있습니다. 시작 버튼의 사용자 제스처에서 오디오를 준비하고 경기 중에만 재생하며, 탭이 숨겨지면 멈춥니다.

## FEVER / 개인 최고
20번 연속 성공하면 10초간 FEVER: 목표 3개, 금색 발광, 가장자리 불꽃, 160BPM 음악과 전용 진입 사운드. 종료 시 2개로 돌아가며 다시 20회 연속 성공으로 충전합니다. 피버 중 실수하면 콤보 배율은 초기화되지만 남은 피버 시간은 유지합니다. 일시정지는 피버 시간도 멈춥니다. 점수 배율 규칙(2/3/4배)은 동일합니다.
내 최고점수는 이 기기의 브라우저 저장소에 보관하며 학교 점수와 별도로 표시합니다. 개인 로그인·온라인 개인 랭킹은 아닙니다. 메인·결과에 표시하고 갱신 시 NEW BEST 배지를 보여줍니다.
`node --experimental-strip-types scripts/verify-fever.ts`로 피버 경계·목표 중복 방지·서버 재생 점수 일치·구버전 검증을 확인할 수 있습니다.

## 시간 보상 / 그래픽 레터링
빨간 블록 적중은 하트 -1, 콤보 초기화, 남은 시간 -1초입니다. 30/60/90 연속 콤보를 달성하면 각각 한 번만 +1초이며, 끊긴 뒤 같은 구간을 반복해도 중복 보상하지 않습니다. 최대 연장 3초, 최대 경기 63초입니다. 페널티로 남은 시간이 0이 되면 즉시 종료하며, 같은 규칙을 서버가 이벤트 기록에서 재계산합니다. 구버전 경기 제출은 v1/v2 규칙으로 계속 검증합니다.
`src/GameArt.tsx`는 시작/FEVER/COMBO/결과 문구의 접근 가능한 SVG 레터링과 불꽃 아이콘입니다. `src/arcade-art.css`는 입체 숫자·붉은 피버 배너·시간 증감 토큰을 담당합니다. `node --experimental-strip-types scripts/verify-clock.ts`로 중복 보상 방지·63초 상한·페널티·종료 경계·서버 일치 여부를 검증합니다.

## 점수 타일 / 학교 변경
초록 목표에는 학교명이나 + 아이콘 대신 다음 성공의 실제 획득 점수(10/20/30/40)를 SVG 숫자로 표시합니다. 예를 들어 4콤보에서는 다음 성공이 5콤보이므로 미리 20점을 표시하며 색상도 다음 점수 단계와 맞춥니다. 콤보·피버·점수 계산 규칙은 같습니다.
학교 카드는 정적인 학교 정보와 명시적인 학교 변경 버튼 한 곳으로 구성됩니다. 보라색 키캡 버튼, 베벨 점수 타일, 시상대 받침대와 네온 테두리는 `src/arcade-skin.css`에 있습니다.

## 종료 순위 연출 브라우저 검증
실제 학교 목록을 반복한 릴이 결과 화면 안에서 여러 바퀴 회전하다 감속하고, 최종 고유 목록의 측정한 위치에 정지합니다. 학교가 한 곳뿐인 경우에도 구분선을 통과하며 회전하고, 정지 후에는 실제 학교만 남깁니다. 움직임은 CSS로 실행하며, 완료 상태는 별도 타이머로 확정합니다. 브라우저의 Web Animations API나 `Animation.finished`에 의존하지 않으며, 다시 보기는 재생 중에도 누를 수 있습니다.

```sh
npx playwright install chromium webkit
npm run test:browser
GR_BROWSER=webkit npm run test:browser
```

배포용 빌드로 모바일 Chromium과 Safari 계열 WebKit을 검사합니다. 애니메이션 API가 없거나 예외를 던지거나 완료되지 않는 경우, CSS 모션 비활성화, 모션 줄이기, 연속 다시 보기에서도 실제 학교 목록·확정 순위·재생 버튼이 정상인지 확인합니다. GitHub Actions에서도 두 엔진으로 실행합니다. 시스템 Chromium을 쓸 때는 `GR_CHROMIUM_PATH=/usr/bin/chromium`을 지정할 수 있습니다.
