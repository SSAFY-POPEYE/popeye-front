# FN-13 작성 중 나가기 경고 (T-12) 계획

- 작성일: 2026-12-18
- 상태: 완료. `dev`로 PR #16을 올림 (12-19, 합치기 전)
- 브랜치: `claude/magical-hypatia-g1xbuu` (T-01~T-03 커밋 `f8c2dfc` 위에 이어서)
- 관련 문서: `docs/test-feedback.md` T-12, `docs/02-screens.md` FN-13, `docs/05-design.md` 4절, `docs/04-resilience.md` 4절(팝업 등록 재전송)
- 계획 문서: 승인 직후 `docs/plans/2026-12-18-FN-13-leave-warning.md`로 저장 (명세에 없던 동작을 더하는 기능 작업)

## Context

서산의 12-17 후기 T-12: "팝업 등록을 할 때 작성하다가 뒤로 가기를 누르면 경고 팝업이 나왔으면 좋겠어 작성 중인 내용 사라진다고". 지금은 경고가 없다. `src`에 `onBeforeRouteLeave`나 `beforeunload`가 없고, `02-screens.md` FN-13에도 없는 동작이라 문구도 새로 써야 한다.

서산이 정한 것 (12-18, 이번 대화):

| 질문 | 정한 것 |
| --- | --- |
| 어디서 경고하나 | 앱 안 이동(뒤로 가기, 취소, "팝업 관리" 링크, 머리말 메뉴 등)은 화면 안 확인 창. 탭 닫기·새로고침·주소 직접 입력은 브라우저 기본 경고(문구는 브라우저가 정함) |
| 확인 창 모양 | 화면 안 확인 창. 예약 시간 만료 창(`ReserveExpiredDialog.vue`)과 같은 틀 |

## 범위

- 하는 것:
  - 입력이 하나라도 있으면 등록 화면을 나갈 때 묻는다
  - 화면 안 확인 창 `HostLeaveDialog.vue`와 탭 닫기 경고(`beforeunload`)
  - 문서: `05` 4절, `06` F-82, `test-feedback.md` T-12, 계획 문서
- 하지 않는 것:
  - 입력을 임시 저장해 두었다 되살리기
  - 다른 화면(회원가입, 리포트 만들기 등)의 경고
  - 등록하는 동안 나가기를 막기 (지금처럼 나가면 요청을 끊는다. 아래 "묻는 경우"대로 확인 창은 뜬다)
  - 새 테스트 (요청받았을 때만)

## 동작

묻는 경우: 아래 칸 중 하나라도 공백이 아닌 글자가 있을 때 ("작성 중")
- 이름, 장소, 소개, 운영 시작일, 운영 종료일, 예약 오픈 시각, 최대 동반 인원, 시간대 행의 날짜·시작·종료·정원
- 빈 시간대 행을 더하거나 지운 것만으로는 묻지 않는다

묻지 않는 경우:
- 아무것도 입력하지 않았을 때
- 등록에 성공해 관리 상세로 갈 때 (`useCreateHostPopup.js`가 `router.replace` 하기 직전에 `created`를 켠다)
- 로그아웃 버튼이나 로그인 만료(401)로 나갈 때. 이미 로그아웃된 뒤라 화면에 남아도 등록할 수 없다 (`authStore.isLoggedIn`이 `false`)

화면 안 확인 창 (새 문구, 확인 필요):
- 제목 "작성 중인 내용이 사라져요"
- 설명 "이 화면을 나가면 입력한 내용은 남지 않아요."
- 버튼 "계속 작성하기"(주 버튼, 처음 초점), "나가기"(보조 버튼)
- Esc와 덮개 바깥은 "계속 작성하기"와 같다. 창이 열린 동안 뒤 화면은 `inert`
- "계속 작성하기"면 이동을 취소하고 입력을 그대로 둔다. 창을 열기 전 초점이 있던 칸으로 초점을 돌려준다
- 브라우저 뒤로 가기도 같은 창이 뜬다. 취소하면 Vue Router가 주소를 되돌린다

탭 닫기·새로고침: 작성 중이고 등록 성공 전이면 `beforeunload`에서 `preventDefault()`. 화면을 떠나면 리스너를 지운다.

## 바꿀 파일

| 파일 | 새로 만듦 / 수정 | 무엇을 |
| --- | --- | --- |
| `src/features/host/HostLeaveDialog.vue` | 새로 만듦 | 확인 창. `stay`, `leave` 이벤트. `ReserveExpiredDialog.vue`의 틀(`fixed inset-0 z-50`, `role="alertdialog"`, `aria-modal`, 열리면 초점)을 따른다. 아이콘은 주의 색 동그라미에 `warning` |
| `src/features/host/hostPopupForm.js` | 수정 | `hasInput(form)`: 위 "작성 중" 판단 (순수 함수) |
| `src/features/host/useCreateHostPopup.js` | 수정 | 성공해서 상세로 옮기기 직전에 켜는 `created`를 돌려준다 |
| `src/features/host/HostPopupNewPage.vue` | 수정 | `onBeforeRouteLeave`: 묻지 않는 경우면 통과, 아니면 확인 창을 열고 고른 값으로 끝나는 Promise를 돌려준다. `beforeunload` 등록·해제. 뒤 화면 `inert`. 확인 창 그리기 |
| `docs/05-design.md` | 수정 | 4절에 "팝업 등록 나가기 확인 창" 줄 |
| `docs/06-open-questions.md` | 수정 | F-82: 정한 것, 새 문구, 묻지 않는 경우 |
| `docs/test-feedback.md` | 수정 | T-12 반영함과 확인 결과 |
| `docs/plans/2026-12-18-FN-13-leave-warning.md` | 새로 만듦 | 이 계획 |

## 구현 순서

- [x] 1. 계획 문서 저장
- [x] 2. `hasInput`, `created`
- [x] 3. `HostLeaveDialog.vue`
- [x] 4. `HostPopupNewPage.vue` (이동 가드, `beforeunload`, `inert`, 초점 되돌리기)
- [x] 5. `lint`, `test`, `build` + MSW 화면 확인
- [x] 6. 문서 (`05`, `06`, `test-feedback.md`, 계획 문서 상태)
- [x] 7. 커밋할 파일과 메시지를 보여 주고 허락받기 (푸시도 따로)

## 커밋 단위

1. `feat(host): 작성 중 나가기 확인 창` — `HostLeaveDialog.vue`, `HostPopupNewPage.vue`, `hostPopupForm.js`, `useCreateHostPopup.js`. `Refs: FN-13`
2. `docs: 작성 중 나가기 경고 계획과 T-12 반영 기록` — 계획 문서, `05`, `06`, `test-feedback.md`. `Refs: FN-13`

## 확인 방법

- 명령: `npm run lint`, `npm run test`(기존 60개), `npm run build` (gzip: 처음 받는 JS, `HostPopupNewPage`)
- MSW (`?mock=ticket-busy`로 모든 API를 MSW가 답하게. Playwright, 데스크톱):
  - 빈 화면에서 취소 → 창 없이 목록으로
  - 이름만 입력 → 취소 → 창. "계속 작성하기" → 그대로, 입력 남음, 초점 되돌아옴. Esc도 같음
  - 입력 → 브라우저 뒤로 가기 → 창. 계속 작성하기 → 주소가 `/host/popups/new` 그대로. 다시 뒤로 가기 → 나가기 → 이전 화면
  - 입력 → 머리말 "팝업" 메뉴 → 창
  - 입력 → 새로고침 → 브라우저 기본 경고(`beforeunload` 대화 상자)가 뜸
  - 입력 → 로그아웃 → 창 없이 팝업 목록으로
  - 맞게 채워 등록 → 창 없이 관리 상세로
- 실제 서버로는 확인하지 않는다 (로컬 백엔드 없음)

### 확인 결과 (12-18)

- `lint` 통과, `test` 60개 통과 (새 테스트 없음), `build` 통과
- gzip: 처음 받는 JS 57.46 kB (전 57.37), `HostPopupNewPage` 5.46 kB (전 4.73), CSS 5.32 kB (그대로)
  - 처음 받는 JS는 처음에 57.62 kB였다. 확인 창의 `@keydown.esc`, `@click.self`가 다른 화면이 쓰지 않던 Vue 도우미를 처음 받는 JS에 붙였다(0.16 kB). 평범한 처리 함수로 바꿨다
  - 남은 0.09 kB는 대부분 `onBeforeRouteLeave`다. scratchpad에서 `router.beforeEach`로 바꿔 보면 0.06~0.09 kB 줄었다. 계획대로 `onBeforeRouteLeave`를 두었다
- MSW 화면 확인 15가지 모두 기대대로였다 (`test-feedback.md` T-12)

## 명세에 없어서 정한 것, 질문

- 경고 범위와 창 모양: 서산 결정 (위 표). `06` F-82에 적는다
- 새 문구 4개(제목, 설명, 버튼 두 개): Claude가 씀, 서산 확인 필요
- "작성 중"의 기준, 묻지 않는 경우(빈 입력, 성공, 로그아웃·만료): Claude가 정함
- 탭 닫기 경고의 문구와 모양은 브라우저가 정해 바꿀 수 없다

## 변경 기록

- 12-18: 확인 창의 Esc와 덮개 바깥 누르기를 `@keydown.esc`, `@click.self` 대신 평범한 처리 함수로 처리했다. 동작은 같고 처음 받는 JS가 gzip 0.16 kB 작다 (계획에 방법은 적지 않았다)
