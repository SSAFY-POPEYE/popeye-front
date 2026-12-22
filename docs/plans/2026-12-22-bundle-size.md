# 번호표 디자인의 처음 받는 용량 줄이기 계획

- 작성일: 2026-12-22
- 상태: 완료. `dev`에 합쳐짐 (PR #22, `cf58d7d`)
- 브랜치: `feat-shadcn-redesign` (이어서 작업. 폴더 `.claude/worktrees/redesign`)
- 관련 문서: `docs/plans/2026-12-22-shadcn-redesign.md`, `docs/04-resilience.md`, `docs/05-design.md` 6절

## Context

번호표 디자인으로 정했지만 처음 받는 공통 JS가 gzip 111 kB로 `dev`(58 kB)의 두 배에 가깝다. 오픈 순간 20만 명이 받는 파일이라 `dev`에 넣기 전에 줄인다. **모양과 문구는 바꾸지 않고**, 줄 서기에서 예약까지 지나는 화면의 부품만 가볍게 만든다.

원인을 재 보니 늘어난 양의 대부분은 머리말의 이름 메뉴와 확인 창이 끌고 오는 Reka UI(34 kB)와 위치 계산(9 kB)이다. 모든 화면이 머리말을 쓰므로 모두가 받는다.

## 방법

원칙: **오픈 순간에 지나는 화면은 모양만 shadcn, 동작은 브라우저 기본 기능으로 만든다.** 팝업 등록, 회원가입, 운영 리포트는 달력, 고르기, 탭처럼 직접 만들기 어려운 것이 있어 shadcn을 그대로 쓴다.

필요할 때 불러오는 방법도 효과는 같았다(73.8 kB와 74.8 kB). 하지만 그 파일을 받지 못하면 로그아웃이나 나가기를 할 수 없고, 접속이 몰릴 때 요청이 더 생긴다. 그래서 고르지 않았다.

| 부품 | 지금 | 바꾼 뒤 |
| --- | --- | --- |
| `ConfirmDialog` (확인 창 3개의 틀) | Reka AlertDialog | `<dialog>`와 `showModal()`. `dev`의 `FocusLeaveDialog`가 쓰던 방식 |
| `AccountMenu` (이름 메뉴) | Reka DropdownMenu | 버튼과 링크 목록. 바깥 누르기, Esc, 화면 이동으로 닫힘 |
| `BookingSteps`, `ProgressBar`, `PageNav` | Reka Stepper, Progress, Pagination | `<ol>`, `role="progressbar"`, 링크 |
| 날짜·시간대 고르기 (`PopupVisitSlots`, `ReserveSlotPicker`) | Reka ToggleGroup | `aria-pressed` 버튼. `dev`와 같은 방식 |
| 글꼴 CSS | 본 CSS에 포함 (화면이 뜨는 것을 막음) | 따로 나눠 앱이 뜬 뒤 연결 |

쓰는 곳이 없어지는 생성 코드(`alert-dialog`, `dropdown-menu`, `avatar`, `stepper`, `progress`, `pagination`)는 `src/shared/shadcn`에서 지운다. 버튼 모양은 지금처럼 `buttonVariants`를 쓴다.

### 예상 효과

임시 사본에서 모형으로 잰 값이다. 실제 값은 끝난 뒤 다시 잰다.

| gzip | `dev` | 지금 | 예상 |
| --- | --- | --- | --- |
| 공통 JS | 58 kB | 111 kB | 약 75 kB |
| 팝업 상세까지 JS 합계 | 72 kB | 135 kB | 약 96 kB |
| 대기 화면까지 | 71 kB | 128 kB | 약 90 kB |
| 예약 화면까지 | 73 kB | 138 kB | 약 95 kB |
| 화면이 뜨기 전에 받는 CSS | 5 kB | 33 kB | 약 18 kB |

`dev`보다는 여전히 17~24 kB 크다. 남는 것은 클래스 병합(`cn`)과 아이콘 등이고, `cn`은 줄여 봐도 2 kB라 빌드 단계를 늘리지 않는다. 글꼴 파일(대기 화면까지 약 209 kB)은 Pretendard를 쓰는 한 그대로다.

### 지켜야 할 동작

| 항목 | 방법 |
| --- | --- |
| 예약 만료 창은 닫히지 않음 | Esc를 막는다. 크롬은 Esc를 두 번 누르면 막아도 닫으므로, 닫히면 바로 다시 연다 |
| 처음 초점 | "계속" 쪽 버튼과 "확인"에 `autofocus` |
| 만료 창이 이어서 뜰 때 초점을 빼앗지 않음 | "계속"일 때만 `close()`를 불러 초점을 되돌린다. 부모가 치울 때는 부르지 않는다 |
| 고른 시간대를 다시 눌러도 풀리지 않음 | 고르기만 있고 풀기는 만들지 않는다 |
| 글꼴 CSS를 받지 못함 | 시스템 글꼴로 계속 보인다. "화면을 다시 불러올게요" 안내가 뜨면 안 되므로 `import()` 대신 `<link>`로 연결한다 |

달라지는 점 하나: 시간대 고르기는 화살표 키 대신 Tab으로 하나씩 옮긴다. `dev`와 같다.

## 하지 않는 것

- 모양, 문구, 줄 서기·대기·예약 흐름의 변경
- 패키지 추가와 삭제, `vite.config.js` 변경
- 개선 후보 P1~P3 (`docs/07-plan.md` 4절)

## 바꿀 파일

- `src/shared/ui/`: `ConfirmDialog`, `FocusLeaveDialog`, `AccountMenu`, `BookingSteps`, `ProgressBar`, `PageNav`
- `src/features/`: `popup/PopupVisitSlots`, `reservation/ReserveSlotPicker`, `reservation/ReserveExpiredDialog`, `host/HostLeaveDialog`
- `src/app/`: `styles.css`(글꼴 줄 빼기), `fonts.css`(새로 만듦), `main.js`(글꼴 연결)
- `src/shared/shadcn/`: 위 폴더 6개 삭제
- `docs/plans/2026-12-22-bundle-size.md`(이 계획), `docs/plans/2026-12-22-shadcn-redesign.md`, `docs/06-open-questions.md` F-91

## 구현 순서

- [x] 1. 확인 창 틀과 확인 창 3개
- [x] 2. 이름 메뉴
- [x] 3. 단계 표시, 진행 막대, 쪽 이동, 날짜·시간대 고르기
- [x] 4. 글꼴 CSS 분리, 안 쓰는 생성 코드 삭제
- [x] 5. 확인과 전후 수치 기록

## 커밋 단위

허락받은 뒤 커밋한다.

1. `refactor(shared): 확인 창과 이름 메뉴를 기본 기능으로 교체`
2. `refactor(shared): 단계 표시와 고르기를 기본 기능으로 교체`
3. `refactor(app): 글꼴 CSS 분리와 안 쓰는 생성 코드 삭제`
4. `docs: 처음 받는 용량 줄이기 결과`

## 확인 방법

- `npm run lint`, `npm run test`, `npm run build`. 전후 gzip을 화면별 합계로 비교
- 바꾸기 전후 화면을 같은 크기로 찍어 모양이 같은지 비교 (목록, 상세, 대기, 예약, 완료, 확인 창, 이름 메뉴. 1280px과 375px)
- 확인 창: 처음 초점, Esc, 덮개 바깥, 로고 확인 창이 떠 있을 때 만료, 만료 창에서 Esc 두 번
- 이름 메뉴: 키보드로 열고 닫기, 바깥 누르기, 이동하면 닫힘, 로그아웃
- 키보드만으로 시간대 고르기부터 예약까지
- MSW 시나리오: `ticket-busy`, `status-down`, `turn-missed`, `slot-just-closed`, `reserve-expires`, `host-create-busy`
- 글꼴 CSS 요청을 막았을 때 화면이 그대로 뜨고 안내가 나오지 않는지

## 결과 (2026-12-22)

`lint`, `test`(60개), `build` 통과.

| gzip | `dev` | 전 | 후 | 전후 차이 |
| --- | --- | --- | --- | --- |
| 공통 JS | 58.23 kB | 110.61 kB | 77.23 kB | -33.38 kB |
| 팝업 목록까지 JS 합계 | 68.1 kB | 122.3 kB | 87.8 kB | -34.5 kB |
| 팝업 상세까지 | 71.7 kB | 134.6 kB | 96.6 kB | -38.0 kB |
| 대기 화면까지 | 70.9 kB | 127.9 kB | 91.0 kB | -36.9 kB |
| 예약 화면까지 | 72.8 kB | 138.2 kB | 95.1 kB | -43.1 kB |
| 화면이 뜨기 전에 받는 CSS | 5.49 kB | 32.67 kB | 15.60 kB | -17.07 kB |
| 화면이 뜬 뒤 받는 글꼴 CSS | 0 | 0 | 14.59 kB | +14.59 kB |

- 모양 비교: 같은 장면 16장(1280px, 375px)을 전후로 찍어 견줬다. 번호 지나감 화면은 차이 0%, 나머지는 0.01~2.24%이고 배치는 같다. 남은 차이는 글자 가장자리와, 이름 메뉴를 열었을 때 첫 줄에 있던 강조가 없어진 것이다
- 확인 창: 처음 초점, Esc, 덮개 바깥, 창 안 누르기, 초점 되돌리기가 전과 같다. 만료 창은 Esc를 네 번 눌러도 닫히지 않는다. 로고 확인 창이 떠 있을 때 만료되면 만료 창만 남고 초점은 "확인"에 있다
- 글꼴 CSS를 막아도 목록이 그대로 뜨고 "화면을 다시 불러올게요" 안내는 나오지 않는다 (배포와 같은 빌드 결과로 확인)
- 확인하지 못한 것: 크롬 말고 다른 브라우저, 화면 낭독기, 느린 연결에서 글꼴이 바뀌는 순간

## 변경 기록

- 계획과 달라진 점 없음.
