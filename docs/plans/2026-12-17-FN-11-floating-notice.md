# FN-11 떠 있는 안내 (T-01~T-03) 계획

- 작성일: 2026-12-17
- 상태: 완료. `dev`로 PR #16을 올림 (12-19, 합치기 전)
- 브랜치: `claude/magical-hypatia-g1xbuu` (T-10 커밋 `b50af16` 위에 이어서. 서산 지시 "바로 이 브랜치에서")
- 관련 문서: `docs/test-feedback.md` T-01·T-02·T-03, `docs/02-screens.md` FN-06·07·08·11, `docs/04-resilience.md` 8절, `docs/05-design.md` 3절 `NoticeBand`·4절 "예약 화면의 진행 띠"
- 계획 문서: 승인 직후 `docs/plans/2026-12-17-FN-11-floating-notice.md`로 저장 (화면 두 개의 동작을 바꾸는 기능 작업이라 버그 수정이 아님)

## Context

서산이 12-17 실제 서버로 예약 화면을 써 보고 남긴 후기:

- T-01: 안내가 화면 맨 위에 뜬다 ("방금 마감된 시간대예요" 등)
- T-02: 안 보이던 안내가 끼어들어 아래 내용이 밀린다. CLS가 나빠지고, 서버가 바쁠 때 잘못 누르게 된다
- T-03: 토스트 같은 다른 안내 방법

지금 예약 화면에는 안내가 `v-if`로 두 군데 끼어든다. 맨 위(`ReservePage.vue`, 남은 시간 아래)와 요약 카드의 예약하기 버튼 위(`ReserveSummary.vue`)다. 대기 화면(`QueuePage.vue`)도 맨 위 연결 안내와, 번호가 지나간 뒤 "다시 줄 서기" 버튼 위의 재시도 안내가 같은 식으로 끼어든다.

서산이 정한 것 (12-17, 이번 대화):

| 질문 | 정한 것 |
| --- | --- |
| 안내 방식 | 화면 아래에 떠 있는 안내(토스트 모양). 내용 위에 얹혀 아무것도 밀지 않는다. 휴대폰에서 버튼 위에 겹치면, 안내를 눌러도 아래 버튼이 눌리지 않게 한다 |
| 범위 | 예약 화면과 대기 화면. 다른 화면과 공통 `NoticeBand` 자체는 그대로 |

## 범위

- 하는 것:
  - 공통 컴포넌트 `FloatingNotices` 새로 만들기 (`shared/ui`. `features/queue`가 다른 기능 폴더를 불러오지 않는 규칙 때문에 공통에 둔다)
  - 예약 화면: 맨 위 두 띠와 요약 카드 안의 띠를 모두 떠 있는 안내로 옮긴다
  - 대기 화면: 맨 위 연결 안내와 "다시 줄 서기" 위 안내를 떠 있는 안내로 옮긴다
  - 문서: `05-design.md`, `06` F-81, `test-feedback.md` T-01~T-03, 계획 문서
- 하지 않는 것:
  - 늘 떠 있는 정보 띠("화면을 닫아도 번호는 유지돼요")는 끼어들지 않으므로 그대로 둔다
  - 팝업 상세의 줄 서기 안내(`PopupBookingPanel.vue`)는 범위 밖. 이미 버튼 아래에 붙어 버튼을 밀지 않는다
  - 안내 문구, 언제 뜨고 지는지(재시도·30초 규칙), 자동으로 사라지는 타이머, 닫기 버튼은 바꾸지 않는다. "방금 마감된 시간대예요"와 "처리하지 못했어요"는 지금처럼 다음에 예약하기를 누를 때까지 남는다
  - 시안(claude-artifacts)은 고치지 않는다 (서산이 고칠지 정한다)
  - 새 테스트 (요청받았을 때만)

## 설계

`src/shared/ui/FloatingNotices.vue`

- props: `notices` (Array, required). 항목은 `{ id, tone, title, description }`. 비어 있으면 아무것도 그리지 않는다.
- 화면 아래 가운데에 고정(`fixed`, `z-40`. 만료 창 `ReserveExpiredDialog`의 `z-50`보다 아래). 폭은 최대 480px, 좌우 16px 여백, 아래는 16px + `env(safe-area-inset-bottom)`.
- 안내 하나하나는 지금의 `NoticeBand`를 그대로 쓴다 (`role="status"`, 색, 아이콘, 문구 그대로). 떠 있어서 뒤 내용과 구분되도록 그림자 `shadow-lg`를 더한다 (디자인 토큰에 그림자가 없어 새로 정함. `05`에 적는다).
- 바깥 틀은 `pointer-events-none`, 안내는 `pointer-events-auto`: 안내가 없는 빈 곳은 아래가 눌리고, 안내를 누르면 아래 버튼이 눌리지 않는다.
- 맨 아래 버튼을 가린 채로 못 내리는 일이 없게, 안내 높이만큼 문서 끝에 빈 자리(`aria-hidden`)를 둔다. 높이는 `ResizeObserver`로 잰다. 문서 맨 끝이라 위 내용은 밀리지 않는다.
- 여러 개면 위아래로 쌓는다. `id`가 같으면 같은 자리에서 내용만 바뀐다 (예: 30초 뒤 주의 → 오류).

`ReservePage.vue`

- 맨 위 `NoticeBand` 두 개를 지우고, 같은 내용을 `FloatingNotices`에 넘긴다. 순서: 연결 안내(`useReserveFlow`의 `notice`), 방금 마감(`JUST_CLOSED_NOTICE`), 예약 진행 안내(`useReserveSubmit`의 `notice`), 없으면 실패 문구(`message`, 오류 띠).
- 루트 `div` 맨 끝에 두어 만료 때 `inert`가 같이 걸리게 한다.

`ReserveSummary.vue`

- `notice`, `message` prop과 `NoticeBand`를 지운다. 예약하기 버튼은 늘 같은 자리에 있다.

`QueuePage.vue`

- 맨 위 `topNotice`와 지나간 번호 화면의 `joinNotice`/`joinMessage`를 `FloatingNotices`로 옮긴다. "화면을 닫아도 번호는 유지돼요"는 그대로.

## 바꿀 파일

| 파일 | 새로 만듦 / 수정 | 무엇을 |
| --- | --- | --- |
| `src/shared/ui/FloatingNotices.vue` | 새로 만듦 | 위 설계 |
| `src/features/reservation/ReservePage.vue` | 수정 | 띠 두 개 삭제, 떠 있는 안내 목록 |
| `src/features/reservation/ReserveSummary.vue` | 수정 | `notice`·`message` prop과 띠 삭제 |
| `src/features/queue/QueuePage.vue` | 수정 | 띠 세 개를 떠 있는 안내로 |
| `docs/05-design.md` | 수정 | 3절에 `FloatingNotices` 줄, 4절 "예약 화면의 진행 띠"와 대기 화면 줄 |
| `docs/06-open-questions.md` | 수정 | F-81: 정한 것, 남는 안내, 시안과 다른 점 |
| `docs/test-feedback.md` | 수정 | T-01·T-02 반영함, T-03 반영함(예약·대기 화면. 다른 화면은 그대로), 확인 결과 |
| `docs/plans/2026-12-17-FN-11-floating-notice.md` | 새로 만듦 | 이 계획 (템플릿 형식) |

## 구현 순서

- [x] 1. 계획 문서 저장
- [x] 2. 바꾸기 전 수치 재기: 지금 코드로 `?mock=slot-just-closed`에서 CLS와 예약하기 버튼 위치(Playwright, `layout-shift` 관찰)
- [x] 3. `FloatingNotices.vue`
- [x] 4. 예약 화면 (`ReservePage.vue`, `ReserveSummary.vue`)
- [x] 5. 대기 화면 (`QueuePage.vue`)
- [x] 6. `lint`, `test`, `build` + MSW 화면 확인과 바꾼 뒤 수치
- [x] 7. 문서 (`05`, `06`, `test-feedback.md`, 계획 문서 상태)
- [x] 8. 커밋할 파일과 메시지를 보여 주고 허락받기 (푸시도 따로)

## 커밋 단위

1. `feat(shared): 화면 아래 떠 있는 안내 추가` — `FloatingNotices.vue`. `Refs: FN-11`
2. `feat(reservation): 예약 화면 안내를 떠 있는 안내로 이동` — `ReservePage.vue`, `ReserveSummary.vue`. `Refs: FN-08, FN-11`
3. `feat(queue): 대기 화면 안내를 떠 있는 안내로 이동` — `QueuePage.vue`. `Refs: FN-06, FN-07, FN-11`
4. `docs: 떠 있는 안내 계획과 T-01~T-03 반영 기록` — 계획 문서, `05`, `06`, `test-feedback.md`. `Refs: FN-06, FN-07, FN-08, FN-11`

## 확인 방법

- 명령: `npm run lint`, `npm run test`(기존 60개), `npm run build` (gzip: 처음 받는 JS, `ReservePage`, `QueuePage` 전후 비교)
- MSW 시나리오 (Playwright, 데스크톱 1280×900과 휴대폰 390×844):
  - 예약: `slot-just-closed`(방금 마감), `reserve-busy`(다시 보내는 중), `reserve-timeout-saved`(결과 확인 중), `slots-down`(연결 불안정, 30초 넘으면 오류색)
  - 대기: `status-down`(대기 중 연결 안내, 30초 넘으면 FN-11), `turn-missed`(지나간 번호 화면. 다시 줄 서기 실패 안내는 시나리오를 둘 겹칠 수 없어 확인 못 할 수 있음)
- 직접 확인할 것:
  - 안내가 뜰 때 예약하기 버튼과 시간대 버튼의 위치가 그대로인지 (버튼 좌표 전후 비교)
  - `slot-just-closed`에서 CLS 전후 수치
  - 휴대폰 폭에서 안내가 버튼을 가릴 때 끝까지 내려 버튼을 볼 수 있는지, 안내를 눌러도 버튼이 눌리지 않는지
  - 만료 창이 안내 위에 오는지
- 실제 서버로는 확인하지 않는다 (로컬 백엔드 없음)

### 확인 결과 (12-17)

- `lint` 통과, `test` 60개 통과 (새 테스트 없음), `build` 통과
- gzip: 처음 받는 JS 57.37 kB (`dev` 57.38), CSS 5.32 kB (`dev` 5.00. 그중 `shadow-lg`가 0.23 kB), `ReservePage` 6.73 kB (6.79), `QueuePage` 3.77 kB (3.78)
- 예약하기 버튼 이동: `slot-just-closed` 데스크톱 103px → 0px, 휴대폰 123px → 0px. `reserve-busy` 115px → 0px (둘 다). layout-shift 합계는 모두 0이 됐다. 자세한 표는 `test-feedback.md` T-03
- 휴대폰에서 안내가 켜진 예약하기 버튼에 겹칠 때 겹친 곳을 누르면 안내가 눌리고 예약 요청은 나가지 않았다. 끝까지 내리면 버튼이 다 보였다
- `slots-down`, `status-down`: 연결 안내가 아래에 떴다가 돌아오면 사라졌다. 대기 화면 카드 위치는 그대로
- 확인 못 함: 대기 화면의 다시 줄 서기 실패 안내, 만료 창과 겹칠 때(코드로만: `z-50` > `z-40`). 오프라인으로 만들어 보려 했으나 MSW 서비스 워커가 오프라인에서도 답해 예약이 성공해 버려 확인이 되지 않았다

## 명세에 없어서 정한 것, 질문

- 안내 방식과 범위: 서산 결정 (위 표). `06` F-81에 적는다
- 떠 있는 안내의 그림자(`shadow-lg`), 폭 480px, 아래 여백 16px: Claude가 정함. 디자인 토큰에 그림자가 없다. 그림자가 CSS를 gzip 0.23 kB 늘려 서산에게 물었고, 12-18 그대로 두기로 정했다
- 결과 안내("방금 마감", "처리하지 못했어요")가 다음 누름까지 떠 있다. 가리는 시간이 길어질 수 있어, 닫기 버튼이나 자동으로 사라지기가 필요한지는 써 보고 정한다 (F-81에 질문으로 남김)
- 시안(ReserveJustClosed, ReserveUnstable, ReserveSubmitting, QueueUnstable)의 안내 위치와 달라진다

## 변경 기록
