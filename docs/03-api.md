# 03. API 계약

기준일 2026-12-13. 팀 노션의 API 명세서를 옮겼다.

**이 문서의 상태:** 필드 이름, 응답 구조, `code` 이름, 검증 길이, 캐시 TTL은 "API 계약 제안"이다. 메서드, 경로, 담당만 목록으로 정해졌고 상세는 구현 완료나 팀 확정이 아니다. 그래서 API 함수와 응답 예시는 `shared/api/endpoints.js`와 `mocks/fixtures`에만 두고, 화면이 응답 모양을 직접 알지 않게 한다.

## 1. 공통 규칙

| 항목 | 규칙 |
| --- | --- |
| 기본 경로 | `/api` (가정). 아래 경로 앞에 붙인다. 주소 전체는 환경 변수 `VITE_API_BASE_URL`로 받는다 |
| 로그인 확인 | 로그인 응답의 액세스 토큰을 `Authorization: Bearer {토큰}` 헤더로 보낸다 (가정. 로그인 유지 방식은 이준희가 정한다) |
| 입장 토큰 | `X-Entry-Token` 헤더 (가정. 입장 권한의 형태는 이준희가 정한다) |
| 형식 | 요청 본문은 `application/json`. 성공은 `{ "code": "...", "data": { ... } }`, 실패는 `{ "code", "message", "fieldErrors" }` |
| 타입 | ID는 JSON 문자열. 대기 번호, 정원, 남은 초, 페이지는 정수 |
| 필수와 null | 설명이 없는 응답 필드는 항상 있다. 정해지지 않았거나 해당하지 않는 값은 `null`, 빈 목록은 `[]` |
| 날짜 | 날짜는 `2026-12-20`, 시각은 오프셋을 포함한 ISO 8601(`2026-12-20T14:00:00+09:00`). 남은 시간은 초 단위 정수. 운영일 검증의 기준 시간대는 `Asia/Seoul` |
| 페이지 | `page`는 0부터, `size`는 기본 20, 최대 100. 목록 응답은 `items`, `page`, `size`, `totalElements`, `totalPages`, `hasNext`. 빈 목록도 200 |
| 회원 확인 | 서버가 토큰에서 회원을 알아낸다. 본문에 회원 ID를 보내지 않는다 |
| 화면 고르기 | 최상위 `code`로 화면을 고르고, 표시할 값은 `data`에서 읽는다. `message`로 분기하지 않는다 |
| 서버 시각 | 남은 시간은 기기 시계가 아니라 API-05의 서버 시각과 응답의 종료 시각으로 계산한다. 화면 안의 경과 시간은 단조 시계로 재고, 탭 복귀와 재접속 때 다시 맞춘다. 만료의 최종 판단은 서버가 한다 |
| 만료 경계 | 서버 접수 시각이 `expiresAt` 이상이면 새 예약은 만료다. `remainingSeconds`는 `max(0, ceil((expiresAt - serverTime) / 1초))` |
| 중복 요청 방지 | `Idempotency-Key`는 API-12(예약)와 API-15(팝업 등록)에 쓴다. API-07(번호표)과 API-09(입장)는 회원과 팝업 하나에 하나뿐이라 키 없이도 같은 결과를 돌려준다 |
| 캐시 | API-08만 공유 캐시 대상이다. API-03~04의 짧은 공개 캐시는 TTL 확정 전까지 적용하지 않는다. 나머지 응답과 모든 오류는 `Cache-Control: no-store` |
| 정원 | 예약 건수 기준. 동반 인원 선택 필드는 없다. 확정 예약 1건에 잔여 정원 1개가 줄어든다 |
| 예약 결과 | 예약은 DB 저장이 확정된 뒤 성공한다 |

## 2. 상태 코드와 재시도

HTTP 상태 코드로 성공·실패와 재시도 여부를 판단하고, 응답의 `code`로 화면과 안내를 고른다.

| 코드 | 언제 나오나 | 프론트가 할 일 | 자동 재시도 |
| --- | --- | --- | --- |
| 400 | 입력값이 규칙에 맞지 않음 | 틀린 칸 아래에 `fieldErrors`의 이유를 보여준다. 입력한 값은 유지 | 안 함. 입력을 고친 뒤 다시 제출 |
| 401 | 로그인하지 않았거나 로그인이 만료됨 | 로그인 화면으로 보내고, 로그인하면 보던 화면으로 돌려보낸다. 번호표는 유지 | 안 함. 로그인 성공 후 원래 화면에서 상태 확인 |
| 403 | 권한이 없음 (오픈 전, 입장하지 않음, 시간 만료) | `code`별 안내 | 안 함 |
| 404 | 없는 팝업이나 예약, 또는 다른 회원의 것 | "찾을 수 없는 …이에요" | 안 함 |
| 409 | 지금 상태와 맞지 않음 (마감, 이미 예약·입장, 차례 지나감) | `code`별 화면 | 안 함. 같은 변경 요청을 자동으로 반복하지 않는다 |
| 429 | 한 사람이 너무 자주 요청함 | "다시 시도하고 있어요" | `Retry-After`만큼 기다린 뒤. **1차에는 쓰지 않는다.** 봇 차단을 넣을 때 사용 |
| 502, 503 | 앞단에서 과부하로 거절하거나 정상 응답을 받지 못함 | 에러 화면 대신 "접속이 많아 다시 시도하고 있어요". 보던 내용은 유지 | `Retry-After`만큼 기다린 뒤. 없으면 1, 2, 4, 8초 뒤, 그다음 10초마다. 사람마다 간격을 조금씩 다르게 |
| 504, 시간 초과 | 서버가 처리했는지 모름 | 줄 서기는 같은 요청을 다시 보낸다. 예약은 API-06으로 결과를 확인한다 | 503과 같은 간격. 30초 넘게 실패하면 장애 안내(FN-11)를 함께 보여준다 |

- 로그인 API의 401 `LOGIN_FAILED`는 로그인 화면에서 오류를 보여준다. 로그인 화면으로 다시 보내지 않는다. 인증이 필요한 API의 401 `UNAUTHORIZED`일 때만 원래 화면 복귀 흐름을 적용한다.
- 앞단이 502·503·504를 HTML이나 빈 본문으로 줄 수 있다. 이때는 HTTP 상태로 위 규칙을 적용한다.
- 응답을 아예 받지 못한 네트워크 오류에는 서버 `code`가 없다. 프론트의 전송 오류로 구분한다.
- 기반시설 오류의 `code` 제안: 500 `INTERNAL_ERROR`, 502 `UPSTREAM_ERROR`, 503 `SERVICE_BUSY`, 504 `GATEWAY_TIMEOUT`. 500에서도 보던 화면을 유지하고, 변경 요청은 결과를 확인한다.

### 재시도할 때 지킬 것

1. 서버가 `Retry-After`를 주면 그 값을 우선한다. 초 단위 숫자와 HTTP 날짜 형식을 모두 해석한다. 없으면 1 → 2 → 4 → 8 → 이후 10초 간격을 쓰고, 동시에 몰리지 않게 지터를 더한다.
2. 첫 줄 서기 요청은 즉시 보낸다. 재시도 때문에 기존 번호표를 새 번호로 바꾸거나 입장·예약 제한 시간을 다시 시작하지 않는다. 동시에 여러 재시도를 보내지 않는다.
3. 503은 처리 전에 거절한 것이라 번호표 발급이나 정원 차감이 일어나지 않았다. 502는 처리 전 거절을 보장하지 않는다. 502에서도 변경 요청의 중복 방지와 결과 확인을 적용한다.
4. 예약 응답이 시간 초과되면 API-06을 조회한다. `RESERVATION_CONFIRMED`이면 반환된 예약 ID로 API-13을 연다. 아직 예약이 보이지 않는다는 이유만으로 실패를 확정하거나 새 키로 다시 예약하지 않는다. 처리 중일 수 있으므로 같은 간격으로 결과 확인을 이어간다.
5. API-12를 다시 보내야 하면 처음의 `Idempotency-Key`와 같은 시간대를 쓴다. 제한 시간이 지난 뒤 새 예약을 시작하지 않는다. 기한 안에 접수된 요청의 결과는 끝까지 확인한다. 확인할 수 없는 동안은 "예약 결과를 확인하고 있어요"를 유지한다.
6. 30초 넘게 실패하면 보던 화면 위에 FN-11 장애 안내를 함께 보여준다. 진행하던 자동 재시도와 결과 확인은 계속하고, 사용자가 화면을 떠나거나 작업을 중단하면 멈춘다. 성공하면 안내를 지운다. 번호표와 확정 예약은 유지하고 시간을 임의로 늘리지 않는다.
7. 회원가입 시간 초과는 로그인으로 가입 여부를 확인하고, 팝업 등록 시간 초과는 같은 키 또는 관리 목록(API-16)으로 결과를 확인한다. 일반 목록·상세 조회 장애는 다시 시도 버튼을 유지한다. 화면 오류 로그(API-18)는 실패를 다시 로그로 보내거나 자동 재시도하지 않는다.

### Idempotency-Key

- 첫 제출 때 만든 UUID다. 같은 제출의 재시도는 같은 키와 같은 본문, 입력을 바꾼 새 제출은 새 키를 쓴다.
- 409 `IDEMPOTENCY_KEY_REUSED`: 다른 요청에 같은 키를 쓴 경우다. 자동 재시도하지 않는다.
- 409 `REQUEST_IN_PROGRESS`: 처리 중이라는 뜻이다. 변경 요청을 반복하지 않고, 예약은 API-06, 팝업 등록은 API-16으로 결과를 확인한다.

## 3. 오류 응답

`application/json`, `Cache-Control: no-store`. `message`는 사용자 안내이고 화면 분기는 `code`로 한다. `fieldErrors`는 항상 배열이며 400에서만 채운다. 여러 입력이 틀리면 함께 온다.

```json
{
  "code": "VALIDATION_FAILED",
  "message": "입력한 내용을 확인해 주세요.",
  "fieldErrors": [
    { "field": "timeSlots[0].endsAt", "reason": "시작 시각보다 늦어야 해요." }
  ]
}
```

```json
{
  "code": "ENTRY_EXPIRED",
  "message": "예약 시간이 끝났어요. 예약하려면 다시 줄을 서 주세요.",
  "fieldErrors": []
}
```

## 4. 에러 코드

| code | 상태 | 뜻 | 화면 | 출처 |
| --- | --- | --- | --- | --- |
| `VALIDATION_FAILED` | 400 | 입력값이 규칙에 맞지 않음 | 틀린 칸 아래에 이유 | 표 |
| `LOGIN_FAILED` | 401 | 이메일이나 비밀번호가 틀림 | "이메일 또는 비밀번호가 맞지 않아요" | 표 |
| `UNAUTHORIZED` | 401 | 로그인하지 않았거나 만료됨 | 로그인 화면으로 이동 | 표 |
| `QUEUE_NOT_OPEN` | 403 | 오픈 시각 전에 줄 서기를 요청함 | "아직 열리지 않았어요"와 남은 시간 | 표 |
| `NO_TICKET` | 403 | 번호표 없이 입장을 요청함 | 팝업 상세로 이동 | 표 |
| `NOT_YOUR_TURN` | 403 | 차례가 오기 전에 입장을 요청함 | 대기 화면으로 이동 | 표 |
| `NOT_ENTERED` | 403 | 유효한 입장 권한 없이 예약 관련 API를 요청함 | 줄 서기 안내 | 표 |
| `ENTRY_EXPIRED` | 403 | 예약 제한 시간 5분이 지난 뒤 새 예약 요청이 도착함. 만료된 입장 권한을 쓰는 요청 포함 | "예약 시간이 끝났어요. 예약하려면 다시 줄을 서 주세요" | 표 |
| `POPUP_NOT_FOUND` | 404 | 없는 팝업, 또는 다른 회원이 등록한 팝업의 관리 정보 | "찾을 수 없는 팝업이에요" | 표 |
| `RESERVATION_NOT_FOUND` | 404 | 없는 예약, 또는 다른 회원의 예약 | "찾을 수 없는 예약이에요" | 표 |
| `TIME_SLOT_NOT_FOUND` | 404 | 시간대가 없거나 다른 팝업 소속 (API-12) | 시간대 다시 조회 | 상세 제안 |
| `EMAIL_DUPLICATED` | 409 | 이미 가입된 이메일 | "이미 가입된 이메일이에요" | 표 |
| `ALREADY_RESERVED` | 409 | 이미 이 팝업을 예약한 회원이 줄 서기를 요청함 | "이미 예약한 팝업이에요" | 표 |
| `ALREADY_ENTERED` | 409 | 이미 입장한 회원이 줄 서기를 요청함 | 예약 화면으로 이동 (남은 시간은 이어서 흐름) | 표 |
| `TURN_MISSED` | 409 | 차례가 온 지 3분이 지남 | "이미 지나간 번호예요"와 다시 줄 서기 버튼 | 표 |
| `QUEUE_TICKET_CHANGED` | 409 | 보낸 번호표가 현재 유효한 번호표와 다름 (API-07, API-09) | API-06으로 다시 확인 | 상세 제안 |
| `SLOT_SOLD_OUT` | 409 | 고른 시간대가 방금 마감됨 | "방금 마감된 시간대예요" | 표 |
| `POPUP_SOLD_OUT` | 409 | 모든 시간대가 마감됨 | 매진 안내 | 표 |
| `ENTRY_NOT_STARTED` | 409 | 제한 시간 시작 전에 예약을 요청함 (API-12) | API-10을 부른 뒤 같은 제출을 다시 보냄 | 상세 제안 |
| `IDEMPOTENCY_KEY_REUSED` | 409 | 같은 키로 다른 내용을 보냄 | 자동 재시도 안 함 | 상세 제안 |
| `REQUEST_IN_PROGRESS` | 409 | 같은 제출을 처리 중 | 반복하지 않고 결과 확인 | 상세 제안 |
| `PAYLOAD_TOO_LARGE` | 413 | 본문 크기 초과 (API-18) | 무시 | 상세 제안 |

- `ALREADY_RESERVED`, `ALREADY_ENTERED`를 받으면 API-07을 반복하지 않는다. API-06에서 예약 ID나 기존 입장 권한·남은 시간을 확인해 해당 화면으로 이동한다.
- `TURN_MISSED`는 새 번호를 자동으로 발급하지 않는다. 사용자가 다시 줄 서기를 선택하면 새 번호표를 요청한다.
- `ENTRY_EXPIRED`를 받아도 이미 보낸 예약의 결과가 미확정이면 API-06으로 확정 여부부터 확인한다. 확정 예약은 기한이 지나도 조회할 수 있다.
- 1차에서는 매진 때문에 줄 서기와 입장을 거절하지 않는다. `POPUP_SOLD_OUT`은 API-11이나 API-12에서만 온다.
- 출처가 "표"인 16개는 노션의 에러 코드 표에 있는 것이고, "상세 제안"인 6개는 API 상세에만 있는 보완 제안이다. 표에 없는 코드는 담당자가 구현 전에 확정한다. **모르는 `code`가 와도 화면이 멈추지 않게 기본 처리를 둔다.**
- API-06은 조회라서 HTTP 200으로 `TURN_MISSED`, `ENTRY_EXPIRED` 상태를 알려준다. 위 표의 409·403은 변경 요청을 거절할 때의 상태 코드다.

## 5. API 목록

| ID | 메서드 | 경로 | 설명 | 권한 | 캐시 | 기능 | 담당 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| API-01 | POST | `/auth/signup` | 회원가입 | 없음 | 안 함 | FN-01 | 이준희 |
| API-02 | POST | `/auth/login` | 로그인 | 없음 | 안 함 | FN-02 | 이준희 |
| API-03 | GET | `/popups` | 팝업 목록 | 없음 | 짧게 (제안) | FN-03 | 박장한 |
| API-04 | GET | `/popups/{popupId}` | 팝업 상세 | 없음 | 짧게 (제안) | FN-04 | 박장한 |
| API-05 | GET | `/server-time` | 서버 시각 | 없음 | 안 함 | FN-04, FN-09 | 박장한 |
| API-06 | GET | `/popups/{popupId}/me` | 이 팝업에서 내 상태 | 로그인 | 안 함 | FN-05~FN-10 | 이준희 |
| API-07 | POST | `/popups/{popupId}/queue/tickets` | 번호표 발급 | 로그인 | 안 함 | FN-05 | 이준희 |
| API-08 | GET | `/popups/{popupId}/queue/status` | 현재 입장 번호 | 없음 | **함** | FN-06 | 이준희 |
| API-09 | POST | `/popups/{popupId}/entry` | 입장 | 로그인 | 안 함 | FN-07 | 이준희 |
| API-10 | POST | `/popups/{popupId}/entry/start` | 예약 제한 시간 시작 | 로그인, 입장 토큰 | 안 함 | FN-09 | 이준희 |
| API-11 | GET | `/popups/{popupId}/time-slots` | 시간대와 남은 자리 | 로그인, 입장 토큰 | 안 함 | FN-08 | 박장한 |
| API-12 | POST | `/popups/{popupId}/reservations` | 예약 | 로그인, 입장 토큰 | 안 함 | FN-08 | 박장한 |
| API-13 | GET | `/reservations/{reservationId}` | 예약 상세 | 로그인 (본인) | 안 함 | FN-10 | 박장한 |
| API-14 | GET | `/members/me/reservations` | 내 예약 목록 | 로그인 | 안 함 | FN-10 | 박장한 |
| API-15 | POST | `/host/popups` | 팝업 등록 | 로그인 | 안 함 | FN-13 | 이준희 |
| API-16 | GET | `/host/popups` | 관리하는 팝업 목록 | 로그인 | 안 함 | FN-12 | 이준희 |
| API-17 | GET | `/host/popups/{popupId}` | 관리하는 팝업 상세 | 로그인 (등록한 회원) | 안 함 | FN-12 | 이준희 |
| API-18 | POST | `/client-errors` | 화면 오류 로그 | 없음 | 안 함 | FN-11 | 박장한 |

FN-14, FN-15(관리자, AI 운영 리포트)의 API는 이 18개에 없다. 아직 정해지지 않았다.

## 6. API 상세

예시의 숫자, 날짜, 문자열은 가짜 데이터다. 모든 API에 2~4절의 공통 실패를 함께 적용한다. 아래 "실패"에는 그 API에만 있는 것을 적었다.

### API-01 회원가입 `POST /auth/signup`

| 본문 | 타입 | 설명 |
| --- | --- | --- |
| `email` | string | 이메일 형식. 서버가 앞뒤 공백을 지우고 대소문자를 정규화한 뒤 중복을 확인 |
| `password` | string | 8자(코드 포인트) 이상, UTF-8 72바이트 이하. 한글(자모 포함), 공백(탭·NBSP·전각 공백 포함), 제어·서식 문자(ZWJ 조합 이모지 포함)는 쓸 수 없음. 12-15 백엔드 규칙에 맞춤 (서산 결정) |
| `name` | string | 공백만으로 채울 수 없음 |
| `birthDate` | string (date) | 오늘보다 이전 날짜 |
| `gender` | string | `FEMALE`, `MALE`, `UNDISCLOSED` |
| `phone` | string | 숫자 10~11자리. 앞자리 0 유지 |

```json
{
  "email": "junhee@example.com",
  "password": "example-pass-1234",
  "name": "이준희",
  "birthDate": "2001-01-01",
  "gender": "UNDISCLOSED",
  "phone": "01012345678"
}
```

성공 201:

```json
{ "code": "SIGNUP_COMPLETED", "data": { "memberId": "101" } }
```

- 이메일 인증은 없다. `Idempotency-Key`를 쓰지 않는다. 두 번째 제출은 409 `EMAIL_DUPLICATED`다.
- 시간 초과 뒤에는 로그인으로 가입 여부를 확인한다. 다시 제출했다가 이메일 중복이 나와도 가입 실패로 단정하지 않는다.
- 실패: 409 `EMAIL_DUPLICATED`

### API-02 로그인 `POST /auth/login`

```json
{ "email": "junhee@example.com", "password": "example-pass-1234" }
```

성공 200:

```json
{
  "code": "LOGIN_COMPLETED",
  "data": {
    "accessToken": "mock-access-token",
    "tokenType": "Bearer",
    "expiresInSeconds": 3600,
    "member": { "memberId": "101", "name": "이준희", "role": "USER" }
  }
}
```

- `expiresInSeconds`의 3600은 예시 값이다. 실제 로그인 유지 기간은 미정이다.
- `role`은 `USER` / `ADMIN` 제안이다. DB에 역할 컬럼이 아직 없다.
- 토큰 보관, 갱신, 로그아웃 방식은 담당자가 정해야 한다. 갱신 API와 로그아웃 API는 없다.
- 로그인 전 경로로 돌아가는 것은 프론트가 처리한다.
- 실패: 401 `LOGIN_FAILED` (이메일 미가입과 비밀번호 불일치를 구분하지 않음)

### API-03 팝업 목록 `GET /popups?page=0&size=20`

성공 200:

```json
{
  "code": "POPUP_LIST",
  "data": {
    "items": [
      {
        "popupId": "501",
        "name": "POP-EYE 체험 팝업",
        "location": "서울 성동구",
        "operationStartDate": "2026-12-21",
        "operationEndDate": "2026-12-23",
        "bookingOpensAt": "2026-12-20T14:00:00+09:00",
        "status": "UPCOMING"
      }
    ],
    "page": 0,
    "size": 20,
    "totalElements": 1,
    "totalPages": 1,
    "hasNext": false
  }
}
```

- 예약 오픈 시각 오름차순, 같으면 `popupId` 오름차순 (제안). 운영 종료일이 지난 팝업은 빠진다.
- `status`: `UPCOMING`(오픈 전), `OPEN`(오픈 뒤 잔여 정원 있음), `SOLD_OUT`(전체 매진).
- 캐시된 매진·오픈 표시는 참고값이다. 실제 줄 서기 가능 여부는 API-07이 검증한다.

### API-04 팝업 상세 `GET /popups/{popupId}`

성공 200:

```json
{
  "code": "POPUP_DETAIL",
  "data": {
    "popupId": "501",
    "name": "POP-EYE 체험 팝업",
    "location": "서울 성동구",
    "description": "팝업 소개",
    "operationStartDate": "2026-12-21",
    "operationEndDate": "2026-12-23",
    "bookingOpensAt": "2026-12-20T14:00:00+09:00",
    "maxCompanions": 1,
    "status": "UPCOMING",
    "timeSlots": [
      {
        "slotId": "701",
        "startsAt": "2026-12-21T13:00:00+09:00",
        "endsAt": "2026-12-21T14:00:00+09:00"
      }
    ]
  }
}
```

- 개인 번호, 입장 토큰, 잔여 정원은 없다. 남은 자리는 API-11에서 확인한다.
- 오픈 카운트다운은 API-05 기준이다. 캐시된 `status`만으로 버튼을 계속 잠그지 않는다. 매진이어도 줄 서기 버튼은 유지한다.
- 실패: 404 `POPUP_NOT_FOUND`

### API-05 서버 시각 `GET /server-time`

성공 200:

```json
{ "code": "SERVER_TIME", "data": { "serverTime": "2026-12-20T13:59:50.000+09:00" } }
```

- `serverTime`은 응답을 만든 시각이다. 캐시하지 않는다.
- 왕복 시간을 고려해 서버 시각을 추정하고, 탭 복귀와 재접속 때 다시 맞춘다.
- 이 API가 실패했다고 기기 시계로 오픈이나 예약 성공을 확정하지 않는다.

### API-06 이 팝업에서 내 상태 `GET /popups/{popupId}/me`

헤더: `Authorization`

성공 200 (대기 중 예시):

```json
{
  "code": "QUEUE_WAITING",
  "data": {
    "popupId": "501",
    "ticket": {
      "ticketId": "ticket-9001",
      "number": 3120,
      "issuedAt": "2026-12-20T14:00:01+09:00",
      "calledAt": null,
      "entryDeadlineAt": null
    },
    "entry": null,
    "reservationId": null,
    "serverTime": "2026-12-20T14:00:10+09:00"
  }
}
```

- 모든 상태에서 `data`의 `popupId`, `ticket`, `entry`, `reservationId`, `serverTime` 키가 있다. `ticket`은 위 구조 또는 `null`, `entry`는 API-09의 `data` 구조 또는 `null`, `reservationId`는 문자열 또는 `null`이다.
- 입장 토큰은 로그인한 본인에게 다시 전달된다. 새로고침과 다른 기기 복귀는 이 응답으로 처리한다.
- 번호표 발급, 입장, 예약 제한 시간 시작을 하지 않는 조회다. 시간 경과에 따른 만료는 반영된다.

| code | 뜻과 프론트 동작 |
| --- | --- |
| `NOT_QUEUED` | 번호표 없음. `ticket`, `entry`, `reservationId`는 `null`. 팝업 상세 |
| `QUEUE_WAITING` | 유효한 번호표, 차례 전. 대기 화면 |
| `QUEUE_READY` | 호출됐고 입장 기한 전. `ticket.calledAt`, `ticket.entryDeadlineAt`이 채워진다. API-09 요청 |
| `TURN_MISSED` | 입장 기한 경과. 안내와 명시적 다시 줄 서기 |
| `ENTRY_GRANTED` | 입장 권한 있음. `entry`가 채워진다. 예약 화면. 제한 시간이 아직 시작 전이어도 이 코드다 |
| `ENTRY_EXPIRED` | 예약 기한 경과. 확정 예약이 없음을 확인한 뒤 만료 안내 |
| `RESERVATION_CONFIRMED` | 확정 예약 있음. `reservationId`가 채워진다. 예약 완료 화면 |

- 매진됐다는 이유로 대기를 끝내지 않는다.
- 예약 응답을 받지 못하면 이 API로 결과 확인을 이어간다. 한 번 조회해서 예약이 없다고 실패를 확정하지 않는다.
- 실패: 404 `POPUP_NOT_FOUND`

### API-07 번호표 발급 `POST /popups/{popupId}/queue/tickets`

헤더: `Authorization`

| 본문 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `requeueFromTicketId` | string | 조건부 | 처음 줄 설 때는 생략(`{}`). 만료 뒤 사용자가 다시 줄 서기를 눌렀을 때만 이전 `ticketId`를 보낸다 (제안) |

성공 201(새 번호표) 또는 200(기존 번호표):

```json
{
  "code": "QUEUE_WAITING",
  "data": {
    "popupId": "501",
    "ticket": {
      "ticketId": "ticket-9001",
      "number": 3120,
      "issuedAt": "2026-12-20T14:00:01+09:00",
      "calledAt": null,
      "entryDeadlineAt": null
    },
    "entry": null,
    "reservationId": null,
    "serverTime": "2026-12-20T14:00:01+09:00"
  }
}
```

- `data`는 API-06과 같은 구조다. 성공 `code`는 `QUEUE_WAITING` 또는 `QUEUE_READY`다.
- 유효한 번호표가 있으면 같은 번호표를 200으로 돌려준다. 동시 요청도 한 장만 만든다. 재시도로 순서나 기한이 바뀌지 않는다.
- 순서의 기준은 서버가 번호 발급을 확정한 순서다. 브라우저에서 누른 시각은 보내지 않는다.
- 매진이어도 번호를 발급한다. 처리 전 503이면 번호를 발급하지 않는다.
- 만료된 번호표가 있는데 `requeueFromTicketId`가 없으면 만료 오류가 온다. 자동으로 새 번호를 받지 않는다.

| 실패 | 언제 |
| --- | --- |
| 403 `QUEUE_NOT_OPEN` | 오픈 전. API-04의 `bookingOpensAt`과 서버 시각으로 남은 시간을 보여준다 |
| 404 `POPUP_NOT_FOUND` | 없는 팝업 |
| 409 `TURN_MISSED` | 이전 번호표의 입장 기한 경과. 명시적 다시 줄 서기 필요 |
| 403 `ENTRY_EXPIRED` | 이전 번호표의 예약 기한 경과. 명시적 다시 줄 서기 필요 |
| 409 `QUEUE_TICKET_CHANGED` | 다시 줄 서기의 기준 번호표가 현재 상태와 맞지 않음. API-06으로 다시 확인 |
| 409 `ALREADY_ENTERED` | 이미 입장함. API-06으로 권한과 기한을 확인하고 예약 화면으로 이동 |
| 409 `ALREADY_RESERVED` | 이미 예약함. API-06으로 예약 ID를 확인하고 내 예약 보기 |

### API-08 현재 입장 번호 `GET /popups/{popupId}/queue/status`

헤더 없음. 본문 없음.

성공 200:

```json
{
  "code": "QUEUE_STATUS",
  "data": {
    "popupId": "501",
    "currentEntryNumber": 3100,
    "observedAt": "2026-12-20T14:00:10+09:00"
  }
}
```

- `currentEntryNumber`는 입장을 허용한 가장 큰 대기 번호다. 아직 호출 전이면 0이다. 오픈 전에도 200과 0이 온다.
- `observedAt`은 원본 스냅샷을 만든 시각이다. 캐시가 응답해도 바뀌지 않는다. 화면의 "마지막 갱신" 시각으로 쓴다.
- 누구에게나 같은 값만 돌려준다. 내 번호, 토큰, 회원 정보는 없다. **요청에 `Authorization`, 쿠키, 쿼리, 직접 만든 헤더를 붙이지 않는다.**
- 프론트는 2초마다 조회한다. 응답 헤더 제안은 `Cache-Control: public, max-age=0, s-maxage=1, must-revalidate`다. 오류 응답은 캐시하지 않는다.
- 내 앞 번호 수는 `max(0, 내 번호 - currentEntryNumber)`다. 실제 대기 인원이나 예상 대기 시간이 아니다.
- 이 값만으로 입장 권한을 확정하지 않는다. API-09가 다시 확인한다.
- 조회에 실패하면 마지막 현황을 마지막 갱신 시각과 함께 그대로 두고 다시 조회한다.
- 실패: 404 `POPUP_NOT_FOUND`

### API-09 입장 `POST /popups/{popupId}/entry`

헤더: `Authorization`

```json
{ "ticketId": "ticket-9001" }
```

성공 200:

```json
{
  "code": "ENTRY_GRANTED",
  "data": {
    "popupId": "501",
    "entryId": "entry-8001",
    "ticketId": "ticket-9001",
    "entryToken": "mock-entry-token",
    "enteredAt": "2026-12-20T14:00:20+09:00",
    "autoStartsAt": "2026-12-20T14:01:20+09:00",
    "startedAt": null,
    "expiresAt": null,
    "remainingSeconds": null,
    "serverTime": "2026-12-20T14:00:20+09:00"
  }
}
```

- 같은 회원, 팝업, 유효한 번호표에는 같은 입장 권한을 200으로 돌려준다. 여러 탭에서 불러도 입장 시각과 자동 시작 시각이 다시 설정되지 않는다.
- `entryToken`은 불투명한 문자열이다. 내용을 해석하지 않는다.
- 제한 시간이 시작되기 전에는 `startedAt`, `expiresAt`, `remainingSeconds`가 `null`이다. API-10을 부르거나 자동 시작된 뒤에는 시각과 0~300 정수가 채워진다.
- `autoStartsAt`은 입장 1분 뒤다. 알림(API-10)이 없어도 서버는 이때부터 5분을 센다.
- 매진이어도 입장을 막지 않는다.
- 예약을 끝낸 뒤 늦게 도착한 입장 요청은 HTTP 200, `code`는 `RESERVATION_CONFIRMED`, `data`는 `{ "reservationId": "..." }`로 온다.

| 실패 | 언제 |
| --- | --- |
| 404 `POPUP_NOT_FOUND` | 없는 팝업 |
| 403 `NO_TICKET` | 본인의 번호표가 없거나 다른 회원의 번호표 |
| 403 `NOT_YOUR_TURN` | 아직 차례가 오지 않음 |
| 409 `TURN_MISSED` | 호출 후 입장 유예(3분) 경과 |
| 403 `ENTRY_EXPIRED` | 이 번호표로 받은 입장 권한의 예약 기한 만료 |
| 409 `QUEUE_TICKET_CHANGED` | 보낸 번호표가 현재 유효한 번호표와 다름 |

### API-10 예약 제한 시간 시작 `POST /popups/{popupId}/entry/start`

헤더: `Authorization`, `X-Entry-Token`. 본문 없음.

성공 200:

```json
{
  "code": "ENTRY_STARTED",
  "data": {
    "entryId": "entry-8001",
    "startedAt": "2026-12-20T14:00:25+09:00",
    "expiresAt": "2026-12-20T14:05:25+09:00",
    "remainingSeconds": 300,
    "serverTime": "2026-12-20T14:00:25+09:00"
  }
}
```

- 예약 화면이 다 그려지면 빈 본문으로 보낸다. 기기 시각은 보내지 않는다.
- `startedAt`은 처음 알림을 서버가 받은 시각과 `autoStartsAt` 중 빠른 쪽이다. `expiresAt`은 `startedAt` + 300초다.
- 같은 입장에는 처음의 시작 시각과 종료 시각이 유지된다. 다시 불러도 `remainingSeconds`만 줄어든다. 새로고침이나 반복 호출로 기한이 늘지 않는다.
- 응답을 잃으면 API-06이나 같은 API-10으로 원래 기한을 확인한다.

| 실패 | 언제 |
| --- | --- |
| 403 `NOT_ENTERED` | 입장 토큰이 없거나 유효한 본인 입장 권한이 아님 |
| 403 `ENTRY_EXPIRED` | 예약 기한 만료. 이미 예약됐는지는 API-06으로 확인 |
| 404 `POPUP_NOT_FOUND` | 없는 팝업 |

### API-11 시간대와 남은 자리 `GET /popups/{popupId}/time-slots`

헤더: `Authorization`, `X-Entry-Token`

성공 200:

```json
{
  "code": "TIME_SLOT_LIST",
  "data": {
    "popupId": "501",
    "maxCompanions": 1,
    "timeSlots": [
      {
        "slotId": "701",
        "startsAt": "2026-12-21T13:00:00+09:00",
        "endsAt": "2026-12-21T14:00:00+09:00",
        "remainingCapacity": 12,
        "status": "AVAILABLE"
      },
      {
        "slotId": "702",
        "startsAt": "2026-12-21T14:00:00+09:00",
        "endsAt": "2026-12-21T15:00:00+09:00",
        "remainingCapacity": 0,
        "status": "SOLD_OUT"
      }
    ],
    "observedAt": "2026-12-20T14:00:30+09:00"
  }
}
```

- 시간대는 시작 시각 오름차순이다. `status`는 `AVAILABLE` / `SOLD_OUT`이다.
- **모든 시간대가 0이면 HTTP 409 `POPUP_SOLD_OUT`이 온다.** 조회인데 409다. 매진 안내를 보여준다. 일부만 매진이면 `TIME_SLOT_LIST`다.
- 조회는 자리를 잡아 두지 않고, 제한 시간을 시작하거나 늘리지 않는다. 제한 시간이 시작되기 전에도 조회할 수 있다.
- 조회 뒤 다른 회원이 예약할 수 있다. 최종 확인은 API-12다.

| 실패 | 언제 |
| --- | --- |
| 403 `NOT_ENTERED` | 입장 토큰이 없거나 유효한 본인 입장 권한이 아님 |
| 403 `ENTRY_EXPIRED` | 예약 기한 경과 |
| 409 `POPUP_SOLD_OUT` | 모든 시간대가 마감됨 |
| 404 `POPUP_NOT_FOUND` | 없는 팝업 |

### API-12 예약 `POST /popups/{popupId}/reservations`

헤더: `Authorization`, `X-Entry-Token`, `Idempotency-Key`(UUID)

```json
{ "slotId": "701" }
```

성공 201(처음 확정) 또는 200(기존 예약):

```json
{
  "code": "RESERVATION_CONFIRMED",
  "data": {
    "reservationId": "10001",
    "reservationNumber": "PE-EXAMPLE-10001",
    "popupId": "501",
    "slotId": "701",
    "createdAt": "2026-12-20T14:00:40+09:00"
  }
}
```

- 본문에 회원 ID, 인원, 남은 자리를 보내지 않는다.
- 같은 키와 같은 요청은 저장된 예약을 200으로 돌려준다. 다른 키로 두 탭에서 요청해도 확정 예약은 하나이고, 기존 예약이 200으로 온다. 이때 "고른 시간대로 바뀌었다"고 보여주면 안 된다.
- 제한 시간이 아직 시작 전이면 API-10을 먼저 부른다.
- 만료 전에 접수된 요청은 처리 중에 시간이 지나도 끝까지 처리된다.
- 성공은 DB 커밋 뒤에만 온다. **시간 초과는 예약 실패가 아니다.** API-06이나 API-13으로 결과를 확인한다.
- 성공한 예약을 다시 조회할 때는 입장 토큰이 만료돼도 거절되지 않는다.

| 실패 | 언제 |
| --- | --- |
| 403 `NOT_ENTERED` | 입장 토큰이 없거나 유효한 본인 입장 권한이 아님 |
| 409 `ENTRY_NOT_STARTED` | 제한 시간 시작 전. API-10을 확인한 뒤 같은 제출을 다시 보냄 |
| 403 `ENTRY_EXPIRED` | 새 예약 요청이 기한 뒤에 접수됐고 확정 예약이 없음 |
| 404 `POPUP_NOT_FOUND` | 없는 팝업 |
| 404 `TIME_SLOT_NOT_FOUND` | 시간대가 없거나 다른 팝업 소속 |
| 409 `SLOT_SOLD_OUT` | 고른 시간대만 마감. API-11을 다시 조회하고, 새로 고른 제출은 새 키 |
| 409 `POPUP_SOLD_OUT` | 모든 시간대 마감 |
| 409 `IDEMPOTENCY_KEY_REUSED` | 같은 키로 경로나 본문을 바꿈 |
| 409 `REQUEST_IN_PROGRESS` | 같은 제출을 처리 중. 반복하지 않고 API-06으로 결과 확인 |

### API-13 예약 상세 `GET /reservations/{reservationId}`

헤더: `Authorization`

성공 200:

```json
{
  "code": "RESERVATION_DETAIL",
  "data": {
    "reservationId": "10001",
    "reservationNumber": "PE-EXAMPLE-10001",
    "popup": {
      "popupId": "501",
      "name": "POP-EYE 체험 팝업",
      "location": "서울 성동구",
      "maxCompanions": 1
    },
    "timeSlot": {
      "slotId": "701",
      "startsAt": "2026-12-21T13:00:00+09:00",
      "endsAt": "2026-12-21T14:00:00+09:00"
    },
    "createdAt": "2026-12-20T14:00:40+09:00"
  }
}
```

- 1차는 확정 예약만 있고 취소 API는 없다.
- 입장 토큰이 필요 없다. 예약 제한 시간이 끝나도 본인이 조회할 수 있다.
- 방문 날짜는 `startsAt`의 한국 날짜로 보여준다.
- 실패: 404 `RESERVATION_NOT_FOUND` (없는 예약과 다른 회원의 예약이 같은 응답)

### API-14 내 예약 목록 `GET /members/me/reservations?page=0&size=20`

헤더: `Authorization`

성공 200: `code`는 `MY_RESERVATION_LIST`. `data.items`의 각 항목은 API-13의 `data`와 같고, 페이지 필드(`page`, `size`, `totalElements`, `totalPages`, `hasNext`)가 붙는다.

- 생성 시각 내림차순, 같으면 `reservationId` 내림차순 (제안).
- 빈 목록도 `MY_RESERVATION_LIST`와 `items: []`다.

### API-15 팝업 등록 `POST /host/popups`

헤더: `Authorization`, `Idempotency-Key`(UUID)

| 본문 | 타입 | 설명 |
| --- | --- | --- |
| `name`, `location`, `description` | string | 비어 있지 않음 |
| `operationStartDate` | string (date) | 운영 시작일 |
| `operationEndDate` | string (date) | 시작일과 같거나 늦음 |
| `bookingOpensAt` | string (date-time) | 서버 현재보다 늦고, 첫 시간대 시작보다 빠름 |
| `maxCompanions` | integer | 0 이상 |
| `timeSlots` | 객체 배열 | 1개 이상 |
| `timeSlots[].startsAt` | string (date-time) | 운영 기간 안 |
| `timeSlots[].endsAt` | string (date-time) | 시작보다 늦고 운영 기간 안. 다른 시간대와 겹치지 않음 |
| `timeSlots[].capacity` | integer | 1 이상. 예약 건수 |

```json
{
  "name": "POP-EYE 체험 팝업",
  "location": "서울 성동구",
  "description": "팝업 소개",
  "operationStartDate": "2026-12-21",
  "operationEndDate": "2026-12-23",
  "bookingOpensAt": "2026-12-20T14:00:00+09:00",
  "maxCompanions": 1,
  "timeSlots": [
    { "startsAt": "2026-12-21T13:00:00+09:00", "endsAt": "2026-12-21T14:00:00+09:00", "capacity": 20 },
    { "startsAt": "2026-12-21T14:00:00+09:00", "endsAt": "2026-12-21T15:00:00+09:00", "capacity": 20 }
  ]
}
```

성공 201(처음 등록) 또는 200(기존 결과):

```json
{ "code": "POPUP_CREATED", "data": { "popupId": "501", "createdAt": "2026-12-19T10:00:00+09:00" } }
```

- 별도 진행자 역할이 필요 없다. 등록한 회원은 서버가 토큰에서 정한다.
- 시간대에는 날짜 필드가 따로 없다. `startsAt`, `endsAt`에 날짜가 들어 있다. 화면에서 받은 날짜와 시각을 합쳐 보낸다.
- 끝과 다음 시작이 같은 인접 시간대는 허용하고, 겹치는 구간은 거절한다.
- 같은 키와 본문이면 처음 만든 팝업을 200으로 돌려준다. 키가 다르면 별도 등록이다. **시간 초과 뒤 새 키로 자동 제출하지 않는다.** 같은 키로 확인하거나 API-16에서 확인한다.
- 성공하면 API-17 화면으로 이동한다.
- 문자열 길이, 시간대 수, 운영 기간의 상한은 미정이다.

| 실패 | 언제 |
| --- | --- |
| 400 `VALIDATION_FAILED` | 입력 규칙 위반. `fieldErrors`의 `field`는 `timeSlots[0].endsAt` 같은 경로 |
| 409 `IDEMPOTENCY_KEY_REUSED` | 같은 키로 다른 등록 내용 |
| 409 `REQUEST_IN_PROGRESS` | 같은 키의 등록 처리 중. API-16으로 결과 확인 |

### API-16 관리하는 팝업 목록 `GET /host/popups?page=0&size=20`

헤더: `Authorization`

성공 200:

```json
{
  "code": "HOST_POPUP_LIST",
  "data": {
    "items": [
      {
        "popupId": "501",
        "name": "POP-EYE 체험 팝업",
        "location": "서울 성동구",
        "operationStartDate": "2026-12-21",
        "operationEndDate": "2026-12-23",
        "bookingOpensAt": "2026-12-20T14:00:00+09:00",
        "status": "UPCOMING",
        "createdAt": "2026-12-19T10:00:00+09:00"
      }
    ],
    "page": 0,
    "size": 20,
    "totalElements": 1,
    "totalPages": 1,
    "hasNext": false
  }
}
```

- 등록 시각 내림차순 (제안). 운영이 끝난 본인의 팝업도 나온다. `status`에 `ENDED`가 추가된다.
- 등록한 팝업이 없어도 200과 빈 목록이다.

### API-17 관리하는 팝업 상세 `GET /host/popups/{popupId}`

헤더: `Authorization`

성공 200: `code`는 `HOST_POPUP_DETAIL`. `data`는 API-04의 `data`에 `createdAt`이 붙고, `timeSlots`의 각 항목에 `capacity`가 붙는다.

```json
{
  "code": "HOST_POPUP_DETAIL",
  "data": {
    "popupId": "501",
    "name": "POP-EYE 체험 팝업",
    "location": "서울 성동구",
    "description": "팝업 소개",
    "operationStartDate": "2026-12-21",
    "operationEndDate": "2026-12-23",
    "bookingOpensAt": "2026-12-20T14:00:00+09:00",
    "maxCompanions": 1,
    "status": "UPCOMING",
    "timeSlots": [
      { "slotId": "701", "startsAt": "2026-12-21T13:00:00+09:00", "endsAt": "2026-12-21T14:00:00+09:00", "capacity": 20 }
    ],
    "createdAt": "2026-12-19T10:00:00+09:00"
  }
}
```

- 예약자 명단과 실시간 현황은 없다.
- 실패: 404 `POPUP_NOT_FOUND` (없는 팝업과 다른 회원의 팝업이 같은 응답)

### API-18 화면 오류 로그 `POST /client-errors`

헤더 없음.

| 본문 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `eventId` | string (UUID) | 예 | 오류 이벤트 하나의 ID |
| `occurredAt` | string (date-time) | 예 | 사용자 기기의 관측 시각 |
| `pagePath` | string | 예 | 쿼리와 해시를 뺀 화면 경로. 최대 200자 (제안) |
| `errorType` | string | 예 | `RENDER_ERROR`, `SCRIPT_ERROR`, `RESOURCE_LOAD_ERROR` |
| `message` | string | 예 | 개인정보와 토큰을 뺀 뒤 최대 1000자 (제안) |
| `stack` | string | 아니요 | 정제한 스택. 최대 4000자 (제안) |
| `appVersion` | string | 아니요 | 배포 버전. 최대 100자 (제안) |

```json
{
  "eventId": "a8b422dd-c601-4cc4-8ec3-9f4ace8f74d0",
  "occurredAt": "2026-12-20T14:00:50+09:00",
  "pagePath": "/popups/501/reserve",
  "errorType": "RENDER_ERROR",
  "message": "예약 화면을 그리는 중 오류",
  "appVersion": "example-1.0.0"
}
```

성공 202:

```json
{ "code": "CLIENT_ERROR_ACCEPTED", "data": { "eventId": "a8b422dd-c601-4cc4-8ec3-9f4ace8f74d0" } }
```

- 요청 전체는 최대 16KiB (제안).
- 토큰, 쿠키, 비밀번호, 전화번호, 이메일, 폼 입력, 네트워크 응답 원문을 보내지 않는다. `stack`의 URL에서도 쿼리와 해시를 지운다.
- 같은 이벤트를 반복해서 보내지 않는다. **이 API의 실패는 다시 로그로 보내지 않고 자동 재시도하지 않는다.** 로그 전송 실패로 사용자 동작을 막지 않는다.
- 실패: 413 `PAYLOAD_TOO_LARGE`
