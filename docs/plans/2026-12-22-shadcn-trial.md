# shadcn-vue 전면 적용 실험 계획

- 작성일: 2026-12-22
- 상태: 완료. `dev`와 거의 같아 보여 이 모양은 채택하지 않고, 이어서 만든 티켓 디자인(`docs/plans/2026-12-22-shadcn-redesign.md`)을 채택했다 (2026-12-22 서산). 브랜치는 비교용으로 남겨 뒀다
- 브랜치: `feat-shadcn-trial` (최신 `dev` `fcd3001`에서 분기). 채택을 정하기 전에는 `dev`에 합치지 않는다
- 관련 문서: `docs/05-design.md`, `docs/02-screens.md`, `docs/04-resilience.md` 14절

## Context

shadcn으로 모든 화면을 만들어 보고, 팀이 직접 써 본 뒤 채택할지 정하려는 실험이다. 그래서 두 가지를 지킨다.

1. **비교가 되게 한다.** 화면 전부를 바꾸되 문구, 흐름, 색(파랑)은 그대로 둔다.
2. **버리기 쉽게 한다.** 별도 브랜치에서만 작업하고 API, 재시도, 대기·예약 로직은 건드리지 않는다.

이 저장소는 Vue라서 React용 shadcn/ui가 아니라 Vue판인 **shadcn-vue**(Reka UI 기반)를 쓴다. JavaScript 모드(`"typescript": false`)는 임시 사본에서 동작을 확인했다. 글꼴 제약은 찾지 못했고, CLI가 고르게 해 주는 글꼴 목록에 Pretendard가 없을 뿐이라 `--font-sans`로 직접 지정한다.

### 정해진 것 (2026-12-22 서산 답변)

| 항목 | 결정 |
| --- | --- |
| 색 | 지금 파랑 `#3182F6` 유지. 모양·간격·모서리는 shadcn |
| 날짜 입력 | shadcn 달력(Popover + Calendar). 이 실험에서만 F-83을 바꾼다 |
| 차트 | shadcn Chart(Unovis)로 교체. 이 실험에서만 F-89를 바꾼다 |
| 패키지·설정 | 아래 1번 변경을 실험 브랜치에서 허락 |

## 범위

**하는 것**: 화면 13개, 찾을 수 없음 화면, 머리말, 확인 창 3개, 공통 컴포넌트 전부. Pretendard 적용. 원본에 없는 shadcn 요소 추가.

**하지 않는 것**
- `shared/api`, `shared/time`, `use*Flow.js`, `use*Submit.js`, `useJoinQueue.js`, `mocks/`의 동작 변경
- 다크 모드, 모바일 전용 화면, 새 API나 새 기능
- `public/fallback.html`: 외부 파일 없이 떠야 하는 화면이라 그대로 둔다
- `docs/05-design.md` 개정: 채택이 정해지면 한다

## 방법

### 1. 패키지와 설정

- 추가: `reka-ui`, `cn`, `class-variance-authority`, `@lucide/vue`, `@vueuse/core`, `@internationalized/date`, `pretendard`, `@unovis/vue`, `@unovis/ts`. 개발용 `tw-animate-css`
- 삭제: `chart.js` (Unovis로 바꾸고 나면 쓰는 곳이 없음)
- 새 파일: `components.json`(style `reka-vega`, base color `neutral`, lucide), `jsconfig.json`(`@/*` 별칭)
- `eslint.config.js`: `src/shared/shadcn/**`에서만 `vue/multi-word-component-names`, `vue/require-default-prop`을 끈다. 생성된 `Button`, `Card`가 이 규칙에 걸리는 것을 확인했다
- CLI는 `class-variance-authority`를 불러오는 코드를 만들면서 `package.json`에는 넣지 않는다. 직접 넣는다

### 2. 두 층으로 나눈다

- `src/shared/shadcn/`: CLI가 만든 원본. 되도록 고치지 않는다
- `src/shared/ui/`: 지금 공통 컴포넌트. **props와 이벤트는 그대로 두고 속만 shadcn으로 바꾼다.** `BaseButton`의 `busy`처럼 실패 동작을 돕는 규칙이 화면 코드 수정 없이 남는다
- 화면(`features/**/*.vue`)은 템플릿을 바꾼다. `<script>`는 불러오기와 표시용 값만 고친다

`src/app/styles.css`에 shadcn 변수(`--primary`, `--border`, `--ring`, `--chart-1` 등)를 지금 토큰 값으로 넣는다. 기존 토큰 중 shadcn에 없는 주의·오류 바탕색은 남긴다.

### 3. 요소 대응

| 지금 | shadcn |
| --- | --- |
| `BaseButton`, `ButtonLink` | Button, Spinner |
| `NoticeBand`, `FloatingNotices` | Alert |
| `EmptyState`, `LoadFailed`, `CrashNotice`, `PageNotFound` | Empty |
| `TextField`, `FieldError`, 소개 입력 | Field, Input, Textarea |
| `DateTimeField`, 날짜 칸 | Popover, Calendar(연·월 선택), Input(시각) |
| `StatusBadge`, `StatCard`, `ProgressBar`, `PageNav` | Badge, Card, Progress, Pagination |
| 확인 창 3개 | AlertDialog |
| 날짜·시간대·성별 고르기 | ToggleGroup |
| 표 4개 | Table |
| 간격 고르기 | Select |
| 리포트 차트 4개 | Chart (Unovis) |
| `AppIcon` | 같은 `name`을 lucide 아이콘으로 연결 |

### 4. 원본에 없지만 넣을 것

| 요소 | 쓰는 곳 |
| --- | --- |
| Skeleton | 처음 불러오는 동안의 목록, 상세, 표 (지금은 빈 화면) |
| Stepper | 줄 서기 → 대기 → 예약 → 완료. `shared/ui`에 두어 `features/queue`의 독립성을 지킨다 |
| Breadcrumb | 상세와 등록 화면의 위치. 지금의 뒤로 링크를 대신한다 |
| Avatar + DropdownMenu | 머리말의 "OOO 님" 메뉴 (마이페이지, 팝업 관리, 운영 리포트, 로그아웃) |
| Tabs | 리포트의 차트와 숫자 표 전환 |
| InputGroup | 비밀번호 보기·숨기기 |
| Item, Separator | 정보 줄, 내 예약, 이동 카드 |
| Tooltip | 아이콘만 있는 버튼 |

Sonner(토스트)는 쓰지 않는다. 잠시 뒤 사라지므로 다시 시도하는 중, 장애 안내에는 맞지 않는다. 새로 쓰는 문구는 해요체로 쓰고 끝날 때 목록으로 알린다.

### 5. 글꼴

`pretendard` 패키지의 가변 글꼴 dynamic subset을 직접 배포한다. 외부 글꼴 서버에 기대지 않는다. 화면에 쓰인 글자 묶음(하나 32~44 kB)만 내려받고 `font-display: swap`이라 글꼴이 늦어도 글자가 보인다. `--font-sans`를 `'Pretendard Variable', Pretendard, system-ui, sans-serif`로 바꾸고 차트 글자에도 적용한다.

### 6. shadcn 기본 동작 중 바꿔야 하는 것

| shadcn 기본 | 이 저장소에서 |
| --- | --- |
| 버튼 36px | 최소 44px, 주 버튼 52px (`05` 2절) |
| Alert의 `role="alert"` | `role="status"` 유지. 재시도 안내가 읽던 것을 끊지 않게 한다 |
| AlertDialog는 바깥을 눌러도 닫히지 않음 | 나가기 확인 창 2개는 지금처럼 "계속"으로 처리 |
| AlertDialog는 Esc로 닫힘 | 예약 만료 창은 닫히지 않게 막는다 |
| 닫힐 때 초점을 되돌림 | 머리말 확인 창이 만료로 치워질 때는 만료 창의 초점을 빼앗지 않는다 |
| ToggleGroup은 고른 것을 다시 누르면 풀림 | 빈 값을 무시한다 |
| Pagination은 버튼 | `<a>` 링크와 `aria-current`를 유지한다 |
| 달력의 날짜 객체 | 폼에는 지금과 같은 `2026-12-26` 문자열만 넣는다. 검사와 보내는 본문이 그대로다 |

방문 시간대 행(최대 500행)의 날짜 칸은 달력을 넣지 않고 기본 입력을 Input 모양으로만 바꾼다.

## 바꿀 파일

| 파일 | 구분 | 무엇을 |
| --- | --- | --- |
| `package.json`, `package-lock.json`, `eslint.config.js` | 수정 | 1번 |
| `components.json`, `jsconfig.json`, `src/shared/shadcn/**` | 새로 만듦 | CLI 설정과 생성 코드 |
| `src/app/styles.css`, `src/app/App.vue` | 수정 | 테마 변수, Pretendard, 화면 틀 |
| `src/shared/ui/*.vue` | 수정 | 3번 대응표 |
| `src/shared/ui/`의 단계 표시, 위치 표시, 뼈대 화면, 날짜 고르기 | 새로 만듦 | 4번, 날짜 입력 |
| `src/features/**/*.vue` | 수정 | 화면 템플릿 |
| `src/features/admin/adminReportFormat.js` | 필요하면 수정 | 차트 자료 모양만. 계산은 그대로 |
| `docs/plans/2026-12-22-shadcn-trial.md` | 새로 만듦 | 이 계획 |
| `docs/06-open-questions.md` | 수정 | 실험 항목 하나와 새 문구 |

## 구현 순서

- [x] 1. 브랜치를 만들고 이 계획을 `docs/plans/`에 저장. 바꾸기 전 화면 캡처
- [x] 2. 패키지, 설정, shadcn 컴포넌트, 테마, Pretendard
- [x] 3. `shared/ui` 교체, 머리말, 확인 창, 찾을 수 없음
- [x] 4. 팝업 목록·상세, 로그인, 회원가입
- [x] 5. 대기, 예약, 예약 완료, 마이페이지
- [x] 6. 팝업 관리 3개 화면
- [x] 7. 관리자 리포트 2개 화면과 차트
- [x] 8. 전체 확인, 용량 비교, 문서

## 커밋 단위

커밋과 푸시는 그때마다 파일과 메시지를 보여 주고 허락받는다.

1. `docs: shadcn 적용 실험 계획`
2. `chore: shadcn-vue와 Pretendard 설정`
3. `feat(shared): 공통 컴포넌트 shadcn 적용`
4. `feat(popup): …`, `feat(auth): …`
5. `feat(queue): …`, `feat(reservation): …`, `feat(my): …`
6. `feat(host): …`
7. `feat(admin): …`
8. `docs: shadcn 실험 결과`

## 확인 방법

- `npm run lint`, `npm run test`, `npm run build`. 있는 테스트는 고치지 않는다
- 미리보기에서 화면 13개를 1280px과 375px 폭으로 확인. 콘솔 오류 0건
- MSW 시나리오(`?mock=이름`):
  - 줄 서기와 대기: `ticket-busy`, `ticket-timeout`, `status-flaky`, `turn-missed`
  - 예약: `slot-just-closed`, `slots-sold-out`, `reserve-busy`, `reserve-timeout-saved`, `reserve-expires`
  - 그 밖: `login-busy`, `signup-invalid`, `list-empty`, `network-down`, `host-create-invalid`, `admin`, `admin-ai-mismatch`
- 직접 확인: 버튼 즉시 잠금, 안내가 떠도 버튼이 밀리지 않음, 키보드만으로 줄 서기부터 예약까지, 확인 창의 초점과 Esc, 값이 없는 구간에서 끊기는 차트 선
- 용량 비교 (gzip). 바꾸기 전 `dev` 실측값:

| 항목 | 전 |
| --- | --- |
| 공통 JS | 58.23 kB |
| CSS | 5.49 kB |
| 대기 화면 조각 | 3.62 kB |
| 예약 화면 조각 | 6.87 kB |
| 리포트 상세 조각 | 62.12 kB |

## 미리 알아 둘 점

- **처음 받는 양이 늘어난다.** 머리말 메뉴의 Reka UI와 글꼴 때문이다. Pretendard의 CSS만 gzip 약 13 kB다. 오픈 순간 20만 명이 받는 파일이라 채택을 정할 때 가장 중요한 숫자다. 끝나면 전후 표로 보고한다.
- **Unovis는 설치가 무겁다.** 지도와 3D 라이브러리까지 의존성으로 딸려 온다. 빌드에 실제로 얼마나 들어가는지 재서 알린다.
- 부하 테스트 기준선은 `dev`로 잰다. 이 브랜치가 섞이면 전후 비교가 깨진다. `loadtest` 워크트리와 열려 있는 `dev → main` PR은 건드리지 않는다.

## 결과 (2026-12-22)

`lint`, `test`(60개), `build` 통과. 용량은 이 브랜치의 파일만 담은 사본에서 쟀다.

| 항목 (gzip) | 전 (`dev`) | 후 | 차이 |
| --- | --- | --- | --- |
| 공통 JS | 58.23 kB | 110.60 kB | +52.37 kB |
| CSS | 5.49 kB | 31.55 kB | +26.06 kB |
| 대기 화면을 바로 열 때 받는 JS 합계 | 70.9 kB (11개) | 128.8 kB (17개) | +57.9 kB |
| 예약 화면을 바로 열 때 받는 JS 합계 | 72.8 kB (10개) | 137.6 kB (21개) | +64.8 kB |
| 팝업 상세를 바로 열 때 받는 JS 합계 | 71.7 kB (14개) | 134.5 kB (23개) | +62.8 kB |
| 리포트 상세 조각 | 62.12 kB | 74.35 kB | +12.23 kB |
| 글꼴 파일 (대기 화면까지 갔을 때) | 0 | 209 kB (8개) | +209 kB |

- 공통 JS가 늘어난 주된 이유는 머리말의 이름 메뉴(DropdownMenu)와 나가기 확인 창(AlertDialog)이다. 둘을 늦게 불러오면 공통 JS가 75.88 kB가 된다. 재 보기만 했고 코드에는 넣지 않았다. 넣는다면 그 파일을 받지 못했을 때 로그아웃과 나가기가 되도록 대신할 것을 함께 만들어야 한다.
- 확인한 시나리오: `ticket-busy`, `status-down`, `turn-missed`, `entered`, `slot-just-closed`, `slots-sold-out`, `reserve-busy`, `reserve-timeout-saved`, `reserve-expires`, `login-busy`, `network-down`, `list-empty`, `many-popups`, `host-create-busy`, `admin`.
- 확인하지 못한 것: `ticket-timeout`, `status-flaky`(더 긴 장애인 `status-down`으로 대신), `signup-invalid`와 `host-create-invalid`의 서버 거절(화면 검사까지만 봄), `admin-ai-mismatch`의 안내 띠, 크롬 말고 다른 브라우저, 실제 서버, 화면 낭독기.

## 변경 기록

- 2026-12-22: `features/admin/AdminMetricChart.vue`를 새로 만들었다. 가리키면 나오는 상자를 차트마다 따로 준비해야 해서 차트 하나를 컴포넌트로 나눴다.
- 2026-12-22: `src/app/shadcn-variants.css`를 새로 만들었다. 생성된 코드가 쓰는 `data-open:` 같은 상태 변형이 CLI 패키지 안에만 있어 그 부분만 옮겼다.
- 2026-12-22: `@vueuse/core`는 최신 15 대신 14.4를 쓴다. `reka-ui`가 14를 써서 15를 넣으면 두 벌이 들어간다.
- 2026-12-22: 생성된 코드에서 두 곳을 고쳤다. `calendar/Calendar.vue`(연·월 고르기의 여백과 이름), `chart/ChartLegendContent.vue`(쓰지 않는 변수). 나머지는 `eslint --fix`로 줄바꿈만 맞췄다.
- 2026-12-22: shadcn `Spinner`는 쓰지 않는다. 같은 모양을 `AppIcon`이 이미 그린다.
- 2026-12-22: 차트의 점 모양 구분은 빠졌다. 선의 색과 점선 모양으로만 구분한다.
- 2026-12-22: 화면 제목이 shadcn 크기(30px, 로그인·회원가입 24px)를 따르면서 F-86의 32px과 달라졌다. 채택하면 어느 쪽으로 할지 정한다.
