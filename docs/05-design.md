# 05. 디자인

기준일 2026-12-13. 화면 시안(2026-12-08, 35장)에서 쓴 값을 옮겼다. 시안은 Claude 디자인 캔버스 "뽀빠이(POP-EYE) 화면 디자인"에 있다.

Claude Code는 claude-artifacts 커넥터로 시안 파일을 직접 읽는다. 화면을 만들기 전에 해당 시안을 먼저 읽고 색, 간격, 문구를 확인한다.

- artifact slug: `bd37bb87-1253-4a46-b1a0-67f31f1110de`
- 화면 파일: `project/<시안 이름>.dc.html`. 이름은 5절의 시안 목록과 같다 (예: `project/QueueUnstable.dc.html`)
- 읽는 도구: `list_files`로 목록을 보고, `read_file`(slug, path)로 읽는다

커넥터를 쓸 수 없는 환경이면 서산이 스크린샷을 `docs/design/`에 넣어 준다. 둘 다 없으면 이 문서의 토큰과 `02-screens.md`의 내용으로 만든다.

## 1. 방향

- 데스크톱 우선. 기준 폭 1280px. 좁아지면 한 줄로 쌓이게만 한다. 모바일 전용 화면은 만들지 않는다.
- 흰 바탕에 담백하게. 포인트 색은 파랑 하나만 쓴다.
- 숫자(번호, 남은 시간, 남은 자리)가 주인공이다. 숫자에는 항상 `font-variant-numeric: tabular-nums`를 준다. 값이 바뀔 때 글자가 흔들리지 않는다.
- 이미지가 없다. 팝업 등록 항목에 이미지가 없어서 카드는 글자만으로 만든다.

## 2. 토큰

Tailwind v4의 `@theme`에 아래 이름으로 넣는다. 색을 컴포넌트에 직접 쓰지 않는다.

### 색

| 이름 | 값 | 쓰는 곳 |
| --- | --- | --- |
| `text` | `#16181D` | 본문, 제목, 큰 숫자. 고른 날짜 버튼의 바탕 |
| `text-sub` | `#3D434E` | 보조 설명 |
| `text-muted` | `#5F6673` | 라벨, 캡션, 마감된 항목 |
| `border` | `#E4E7EC` | 카드와 구분선 |
| `border-strong` | `#C5CAD3` | 고를 수 있는 항목의 테두리 |
| `surface` | `#FFFFFF` | 바탕 |
| `surface-sub` | `#F6F7F9` | 남은 시간 상자, 마감된 항목 |
| `track` | `#F1F3F6` | 진행 막대의 바탕 |
| `primary` | `#3182F6` | 주 버튼, 진행 막대 |
| `primary-text` | `#1B64DA` | 링크, 안내 아이콘 (hover `#1957C2`) |
| `primary-soft` | `#E8F3FF` | 안내 띠의 바탕 (테두리 `#C9E2FF`) |
| `danger-text` | `#B42318` | 남은 자리가 적을 때, 입력 오류. 오류 띠의 글자와 아이콘 |
| `danger-border` | `#D92D20` | 틀린 입력 칸의 테두리 (시안 SignupError, 2026-12-14) |
| `danger-soft` | `#FEF1F0` | 오류 띠의 바탕 (테두리 `danger-soft-border` `#F7C8C3`) |
| `warning-text` | `#6B4A00` | 주의 띠의 글자와 아이콘, 연결이 불안정할 때의 갱신 문구 |
| `warning-soft` | `#FFF6DB` | 주의 띠의 바탕 (테두리 `warning-soft-border` `#F2D98A`) |
| `disabled` | `#E9ECF1` | 꺼진 버튼의 바탕 (글자 `#5A606C`). 진행 중 버튼도 같은 바탕에 `text` 글자 |

`danger-soft`, `warning-*`는 시안(PopupDetailFailing, QueueUnstable, ReserveUnstable, LoginBusy)에서 옮겼다 (2026-12-13).

주 버튼(`#3182F6` 바탕에 흰 글자)의 명도 대비는 약 3.7:1이다. 버튼 색을 더 진하게 할지는 아직 정하지 않았다 (`06-open-questions.md` D-3). 색을 토큰 한 곳에서만 쓰면 나중에 바꾸기 쉽다.

### 글자

- 글꼴: `Inter, 'Noto Sans KR', system-ui, sans-serif`. 기본 16px, 줄 높이 1.5.
- 웹 폰트는 전송량을 늘린다. 글꼴 파일을 넣을지, 시스템 글꼴만 쓸지는 빌드 크기를 보고 정한다 (`06-open-questions.md` D-4). 정하기 전에는 시스템 글꼴 순서(`system-ui`)로 시작한다.

| 쓰임 | 크기 | 굵기 | 그 밖 |
| --- | --- | --- | --- |
| 내 번호 (대기 화면) | `clamp(64px, 18vw, 112px)` | 800 | 줄 높이 1, 자간 -0.04em |
| 남은 예약 시간 | 40px | 800 | 줄 높이 1, 자간 -0.03em |
| 현황 숫자 | 28px | 700 | 자간 -0.02em |
| 화면 제목 (h1) | 26px | 700 | 줄 높이 1.3, 자간 -0.02em |
| 카드 제목 (h2) | 20px | 700 | 줄 높이 1.35 |
| 항목 제목 | 17px | 700 | |
| 본문 | 16px | 400 | |
| 보조 | 15px | 400~600 | |
| 캡션, 라벨 | 13~14px | 400~600 | |

### 모양

| 항목 | 값 |
| --- | --- |
| 모서리 | 버튼 10px, 항목과 안내 띠 12px, 카드 16px, 진행 막대 999px |
| 테두리 | 1px |
| 카드 안쪽 여백 | 20~28px |
| 화면 여백 | 위 32~48px, 좌우 24px, 아래 72px |
| 간격 | 4, 8, 12, 16, 20, 28, 32px |
| 본문 최대 폭 | 대기 화면 720px, 예약 화면 1080px |
| 누를 수 있는 것의 최소 높이 | 44px. 주 버튼은 52px |

## 3. 공통 컴포넌트 (`shared/ui`)

| 컴포넌트 | 설명 |
| --- | --- |
| `AppHeader` | 높이 64px 이상, 좌우 여백 32px, 아래 테두리. 왼쪽에 로고 글자 "POP-EYE"(20px, 800), 오른쪽에 화면 맥락(팝업 이름)이나 메뉴. 대기·예약 화면(`route.meta.focus`)은 시안 QueueWaiting처럼 로고를 링크로 두지 않고 메뉴 대신 팝업 이름(14px `text-sub`)만 보여준다 (2026-12-14 서산 결정) |
| `BaseButton` | 높이 52px, 좌우 여백 24px, 모서리 10px, 16px 600. 상태: 기본, 진행 중(잠금 + 문구 + 도는 표시), 꺼짐(`disabled` 색, `cursor: not-allowed`). **누르는 순간 잠그는 동작을 이 컴포넌트가 돕는다** |
| `NoticeBand` | 안내 띠. `role="status"`, 아이콘 + 제목(15px 600) + 설명(14px). 안쪽 여백 14px 16px, 모서리 12px. 종류: 정보(파란 바탕, 동그라미 i), 완료(`surface-sub` 바탕, `border` 테두리, 파란 체크. 시안 Login의 가입 직후), 주의(노란 바탕, 도는 표시. 다시 시도하는 중), 오류(빨간 바탕, 삼각형. 30초 넘게 실패). 장애 안내(FN-11)도 이것으로 보여준다 |
| `FloatingNotices` | 화면 아래에 떠 있는 안내. 예약·대기 화면만 쓴다 (2026-12-17 서산 결정, `06` F-81). 안에는 `NoticeBand`를 그대로 쓰고, 여러 개면 8px 간격으로 쌓는다. 가운데, 최대 폭 480px, 좌우 16px, 아래 16px(+ 휴대폰 안전 영역), `z-40`(만료 창 아래), 그림자 `shadow-lg`. 보던 내용 위에 얹어 아무것도 밀지 않는다. 안내를 누르면 아래 버튼이 눌리지 않는다. 안내가 있는 동안 문서 끝에 안내 높이만큼 빈 자리를 두어, 가려진 버튼까지 내릴 수 있다 |
| `FieldError` | 입력 칸 아래의 오류 문구. `fieldErrors`의 `reason`을 그대로 보여준다 |
| `TextField` | 라벨, 입력, 오류. 오류가 나도 입력한 값을 지우지 않는다. 날짜·시각은 `type="date"`·`"time"`(브라우저 기본 입력)과 `min`·`max`를 쓴다. 글자로 모양을 맞춰 쓰게 하지 않는다 (2026-12-18, `06` F-83) |
| `DateTimeField` | 라벨 하나 아래에 날짜 칸(`date`)과 시각 칸(`time`), 도움말·오류 한 줄. 넓으면 나란히, 좁으면(한 칸 160px 미만) 위아래로. 값은 `"2026-12-26 10:00"` 문자열 하나. 예약 오픈 시각, 리포트 시작·끝 시각 (2026-12-18, `06` F-83) |
| `StatCard` | 라벨(14px, `text-muted`) + 숫자(28px 700) + 단위(16px 600). 안쪽 여백 20px 24px, 모서리 16px. 대기 화면의 "현재 입장 번호", "내 차례까지". 지나간 번호는 `text-muted`와 취소선 (시안 QueuePassed) |
| `ProgressBar` | `role="progressbar"`. `tone`으로 세 모양: 대기(높이 8px, `track` 바탕에 `primary` 막대, 시안 QueueWaiting), 남은 예약 시간(6px, `border` 바탕에 `text` 막대, 시안 Reserve), 1분 이하·만료(6px, `danger-soft-border` 바탕에 `danger-border` 막대, 시안 ReserveLastMinute) |
| `Countdown` | `serverClock` 기준으로 남은 시간을 `mm:ss`로 보여준다. 예약 화면만 쓰므로 `features/reservation/ReserveCountdown.vue`에 두었다 (2026-12-15) |
| `EmptyState` | 빈 목록 문구와 다음 행동 버튼. 동그라미 아이콘 + 제목 22px 700. `LoadFailed`와 같은 틀 (시안 ListEmpty, NotFound) |
| `LoadFailed` | "불러오지 못했어요"와 다시 시도 버튼 |
| `PageNotFound` | "찾을 수 없는 …이에요"와 이동 버튼 |
| `PageNav` | 20개씩 나눈 목록의 이동. 이전, 번호(지금 쪽 주변 5개), 다음. 44px 정사각, 지금 쪽은 `text` 바탕 흰 글자 (시안 Main) |
| `StatusBadge` | 상태 알약. 높이 28px, 13px 600. 예약 예정 `track` 바탕 `text`, 예약 중 `primary-soft` 바탕 `primary-text`, 매진 `track` 바탕 `text-muted` (시안 Main) |
| `ButtonLink` | 버튼 모양의 이동 링크(`RouterLink`). 모양은 `BaseButton`과 같다. 예: "로그인하고 줄 서기", "내 예약 보기" |

## 4. 화면별 요점

| 화면 | 요점 |
| --- | --- |
| 대기 화면 | 가운데 정렬. "내 번호" 라벨 → 큰 번호 → 진행 막대 → `StatCard` 두 개("현재 입장 번호", "내 차례까지 N번") → "마지막 갱신 14:03:22 · 2초마다 새로 확인해요" → 안내 띠("화면을 닫아도 번호는 유지돼요" / "차례가 오면 3분 안에 돌아와 주세요."). 연결 안내(시안 QueueUnstable은 맨 위)와 번호가 지나간 뒤 다시 줄 서기 안내는 `FloatingNotices`로 화면 아래에 띄운다 (2026-12-17, `06` F-81) |
| 예약 화면 | 맨 위에 남은 시간 상자("남은 예약 시간" + `04:32` + 진행 막대 + "5분 안에 예약을 끝내 주세요. 시간이 끝나면 다시 줄을 서야 해요."). 아래는 두 단: 왼쪽에 제목 "방문 시간대를 골라 주세요", 날짜 버튼 줄, 시간대 격자. 오른쪽에 요약 카드(팝업 이름, 장소, 고른 시간대, 동반 인원 안내, 예약하기 버튼) |
| 시간대 항목 | 높이 76px 이상. 시간(`12:00–13:00`, 17px 700)과 "남은 자리 N". 자리가 적으면(`LOW_SEATS` 이하) 숫자를 `danger-text`로. 마감이면 `surface-sub` 바탕, 취소선, "마감", 누를 수 없음 |
| 날짜 버튼 | 84×60px. 고른 날짜는 `text` 색 바탕에 흰 글자. `aria-pressed` 사용 |
| 예약 화면 안내 | "남은 자리는 예약 버튼을 누른 순간 줄어요. 고르는 동안에는 자리를 잡아 두지 않아요." 동반 인원: "최대 N명까지 함께 올 수 있어요. 인원은 따로 고르지 않아요." |
| 남은 시간 상자 | `surface-sub` 바탕, "남은 예약 시간" 15px 600 + 숫자 40px 800 + 안내 14px + 6px 막대. 1분 이하와 만료는 `danger-soft` 바탕, `danger-soft-border` 테두리, `danger-text` 글자 (시안 ReserveLastMinute, ReserveExpired) |
| 고른 시간대 | 2px `primary` 테두리(안쪽 여백을 1px씩 줄여 크기 유지), `primary-soft` 바탕, 오른쪽에 `primary` 체크 (시안 ReserveLastMinute) |
| 예약 화면의 진행 띠 | 모두 `FloatingNotices`로 화면 아래에 띄운다 (2026-12-17 서산 결정, `06` F-81). 위에서부터 연결 불안정(주의, 30초 넘으면 FN-11), 방금 마감(오류), 503으로 다시 보내는 중·결과를 확인하는 중(주의) 또는 처리하지 못함(오류). 색과 문구는 시안 그대로이고 자리만 다르다. 시안은 다시 보내는 중·결과 확인을 요약 카드 안 예약하기 버튼 위에(ReserveSubmitting), 방금 마감과 연결 불안정을 남은 시간 상자 아래에(ReserveJustClosed, ReserveUnstable) 두었다 |
| 매진 | 남은 시간 상자 대신 흰 카드에 "매진됐어요"(24px 700) / 설명 / "팝업 목록으로". 시간대는 모두 마감으로 (시안 ReserveSoldOut) |
| 시간 만료 창 | `text` 56% 덮개 위에 흰 창(최대 폭 420px, 모서리 20px, 안쪽 32px). `danger-soft` 동그라미에 시계, 제목 24px, "확인"(주 버튼, 꽉 채움). `role="alertdialog"`, 열리면 "확인"에 초점, 뒤 화면은 `inert` (시안 ReserveExpired) |
| 예약 완료 | 최대 폭 600px, 카드 안쪽 40px. 파란 동그라미 체크, 제목 32px, 예약 번호·팝업·장소·방문 날짜와 시간대 줄(라벨 `text-muted`, 값 오른쪽 600), "마이페이지로"(주)와 "팝업 목록"(보조) 반씩 (시안 Complete) |
| 마이페이지 | 최대 폭 880px. 제목 32px, "OOO 님". "내 예약" 카드: 팝업 이름 18px 700, 달력·위치 아이콘 줄 14px `text-sub`, 오른쪽에 "예약 번호". "팝업 관리" 링크 카드에 오른쪽 화살표 (시안 My, MyEmpty) |
| 팝업 목록 | 카드 격자. 이름, 장소, 운영 기간, 상태 표시, 예약 예정이면 오픈 시각 |
| 팝업 상세 | 정보와 줄 서기 버튼. 버튼 문구는 `02-screens.md`의 FN-04 표 |
| 팝업 관리 목록 | 제목 "팝업 관리" 32px + "내가 등록한 팝업이에요.", 오른쪽에 "팝업 등록"(주, 더하기 아이콘). 표(이름 링크, 운영 기간, 예약 오픈 시각, 상태): 머리 `surface-sub` 13px 600 `text-muted`, 칸 여백 16px 15px. 비어 있으면 더하기 아이콘의 안내 상자 "아직 등록한 팝업이 없어요" + 팝업 등록 (시안 HostList, HostEmpty) |
| 팝업 관리 상세 | "팝업 관리" 뒤로 링크, 상태, 이름 32px. 왼쪽 "등록한 정보" 줄(장소, 소개, 운영 기간, 예약 오픈, 최대 동반 인원), 오른쪽 "시간대별 정원" 표(날짜, 시간대, 정원 N건, 최대 방문 인원 N명)와 설명 14px (시안 HostDetail) |
| 팝업 등록 | 최대 폭 800px. 흰 카드 세 개(기본 정보, 일정과 인원, 방문 시간대, 안쪽 28px). 시간대 행은 날짜·시작·종료·정원·삭제(48px) 칸, 행 아래 오류 한 줄. "시간대 추가"(보조, 44px), 최대 방문 인원 정보 띠, 오른쪽 아래 취소·등록하기. 틀리면 맨 위 오류 띠 "입력한 내용을 확인해 주세요" (시안 HostNew, HostNewError) |
| 팝업 등록 나가기 확인 창 | 시안 없음. 시간 만료 창과 같은 틀: `text` 56% 덮개 위에 흰 창(최대 폭 420px, 모서리 20px, 안쪽 32px). `warning-soft` 동그라미에 삼각형, 제목 24px "작성 중인 내용이 사라져요", 설명 "이 화면을 나가면 입력한 내용은 남지 않아요.", "계속 작성하기"(주, 꽉 채움, 처음 초점)와 "나가기"(보조, 꽉 채움)를 위아래로. `role="alertdialog"`, Esc와 덮개 바깥은 계속 작성하기, 뒤 화면은 `inert` (2026-12-18, `06` F-82) |

## 5. 시안 목록

스크린샷을 요청할 때 이 이름을 쓴다.

| 화면 | 시안 (상태) |
| --- | --- |
| 팝업 목록 | Main, ListEmpty(비어 있음), ListFailed(불러오지 못함) |
| 팝업 상세 | PopupDetail(오픈 전), PopupDetailOpen(줄 서기), PopupDetailGuest(로그인 안 함), PopupDetailIssuing(번호표 발급 중), PopupDetailFailing(30초 넘게 실패), PopupDetailReserved(이미 예약함), NotFound(찾을 수 없음) |
| 회원가입 | Signup, SignupError(입력 오류) |
| 로그인 | Login(가입 직후), LoginError(정보가 틀림), LoginBusy(접속이 몰림) |
| 대기 화면 | QueueWaiting(대기 중), QueueEntering(입장 중), QueuePassed(번호 지나감), QueueUnstable(연결 불안정) |
| 예약 화면 | Reserve(시간대 고르기), ReserveLastMinute(1분 남음), ReserveJustClosed(방금 마감), ReserveSubmitting(결과 확인 중), ReserveUnstable(연결 불안정), ReserveSoldOut(매진), ReserveExpired(시간 만료) |
| 예약 완료 | Complete |
| 마이페이지 | My, MyEmpty(예약 없음) |
| 팝업 관리 | HostList, HostEmpty(등록한 팝업 없음), HostDetail, HostNew, HostNewError(입력 오류) |
| 화면 오류 | Crash(다시 불러오기) |

시안이 없는 것:

- 관리자 리포트 목록과 상세 (FN-14, FN-15). 시안을 만든 뒤에 추가된 기능이다. 같은 토큰과 컴포넌트로 만든다.
- 화면 파일을 받지 못했을 때의 안내 페이지 (`public/fallback.html`).
- 가입과 등록의 응답 시간 초과 안내, 예약 목록 불러오기 실패.

시안과 명세가 다르면 명세가 먼저다. 시안은 12/8 기준이고 명세는 그 뒤에 바뀌었다. 시안 속 팝업 이름, 번호, 날짜는 지어낸 예시다.

## 6. 접근성

- 버튼은 `<button>`, 이동은 `<a>`(RouterLink)를 쓴다.
- 잠긴 버튼에는 `disabled`와 진행 중 문구를 함께 준다.
- 바뀌는 안내(재시도 중, 장애 안내, 남은 시간 경고)는 `role="status"`나 `aria-live="polite"`로 알린다. 2초마다 바뀌는 숫자에는 붙이지 않는다.
- 색만으로 상태를 알리지 않는다. 마감은 글자("마감")로도 보여준다.
- 키보드만으로 줄 서기부터 예약까지 할 수 있어야 한다.
