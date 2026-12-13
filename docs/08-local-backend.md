# 08. 로컬 백엔드와 실제 API 연결

기준일 2026-12-13. 백엔드는 아직 개발 중이다. 화면은 가짜 API(MSW)로 먼저 만들고, 백엔드가 준비된 API부터 하나씩 실제 서버로 옮긴다.

## 1. 원칙

| 무엇 | 어떻게 |
| --- | --- |
| 화면 개발 | MSW로 끝까지 만든다. 백엔드 일정을 기다리지 않는다 |
| 실제 API 연결 | 화면 작업과 다른 작업, 다른 커밋으로 한다. API 하나씩 옮긴다 |
| 첫 연결 | 회원가입과 로그인. 공통 규칙(기본 경로, CORS, 오류 모양, 토큰 헤더)을 일찍 확인한다 |
| 실패 상황 | 503, 시간 초과, 매진은 실제 서버로 만들 수 없다. 연결한 뒤에도 MSW 시나리오로 확인한다 |
| 어긋난 곳 | 조용히 맞추지 않는다. 목록으로 알리고 `03-api.md`, `endpoints.js`, `mocks/fixtures`를 함께 고친다 |

## 2. 로컬 백엔드 띄우기 (Mac)

백엔드 저장소는 프론트 저장소와 다른 폴더에 clone한다. **Claude Code는 백엔드 저장소의 파일을 고치지 않는다.** 아래 명령은 백엔드 담당자가 만든 Windows용 준비 앱이 하는 일을 Mac 명령으로 옮긴 것이다. Mac에서 검증하지 않았으므로, 실패하면 추측으로 고치지 말고 오류를 그대로 알린다.

준비물: JDK 21, Docker Desktop, 백엔드 저장소(`gradlew`와 `compose.yaml`이 있는 폴더).

```bash
cd <popeye-backend 폴더>

# 1. 로컬 테스트용 JWT 키. 한 번만 만든다. 백엔드 저장소 밖에 둔다
mkdir -p ~/.popeye/local-jwt
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out ~/.popeye/local-jwt/private.pem
openssl pkey -in ~/.popeye/local-jwt/private.pem -pubout -out ~/.popeye/local-jwt/public.pem

# 2. MySQL, Redis 시작
docker compose up -d --wait --wait-timeout 120 mysql redis

# 3. DB 스키마와 개발용 팝업 시드
docker compose run --rm --no-deps flyway-dev

# 4. 서버 실행 (이 터미널에만 적용된다)
export JWT_PRIVATE_KEY_PATH="$HOME/.popeye/local-jwt/private.pem"
export JWT_PUBLIC_KEY_PATH="$HOME/.popeye/local-jwt/public.pem"
export JWT_ACCESS_TOKEN_TTL=120s
export AUTH_MAX_CONCURRENT_LOGINS=1
export DB_URL='jdbc:mysql://127.0.0.1:3306/popeye?allowPublicKeyRetrieval=true&sslMode=DISABLED'
export DB_USERNAME=popeye
export DB_PASSWORD=popeye-local
export REDIS_HOST=127.0.0.1
export REDIS_PORT=6379
./gradlew :core-app:bootRun
```

- `Started PopeyeBackendApplication`이 보이면 준비가 끝난 것이다.
- Swagger: `http://localhost:8080/swagger-ui.html`
- 포트: 서버 8080, MySQL 3306, Redis 6379
- 끄기: 서버는 `Ctrl+C`, DB는 `docker compose stop mysql redis` (데이터는 남는다)
- 개인키와 발급받은 토큰은 커밋하거나 공유하지 않는다.

| 서버 설정 | 로컬 기본값 | 프론트에서 알아둘 것 |
| --- | --- | --- |
| `JWT_ACCESS_TOKEN_TTL` | `120s` | 2분 뒤 401이 온다. 로그인 만료 흐름을 시험하기 좋다. 대기 화면을 오래 볼 때는 값을 늘려서 서버를 띄운다 |
| `AUTH_MAX_CONCURRENT_LOGINS` | `1` | 뜻이 확인되지 않았다 (`06-open-questions.md` C-13) |

두 값은 로컬 테스트용이고 운영 정책이 아니다.

## 3. 프론트에서 붙이기

- API 주소는 `VITE_API_BASE_URL`로 받는다. 개인 설정은 `.env.development.local`에 두고 커밋하지 않는다.
- 개발 서버에서는 Vite의 `server.proxy`로 API 경로를 `http://localhost:8080`에 넘긴다 (제안). 같은 출처가 되어 CORS 설정 없이 붙는다. 배포 환경의 CORS는 따로 확인해야 한다 (`06-open-questions.md` E-4).
- 프록시 경로는 기본 경로를 확인한 뒤 정한다. 백엔드의 Swagger 경로가 `/auth/signup`으로 적혀 있어 `/api`가 붙는지 아직 모른다 (`06-open-questions.md` A-1).

## 4. API 하나씩 옮기기

MSW가 대신 답하는 API의 목록을 파일 하나에 둔다 (제안: `src/mocks/mockedApis.js`).

```js
// 여기 있는 API만 MSW가 답한다. 실제 서버에 붙인 API는 지운다.
export const mockedApis = [
  'API-01', 'API-02', 'API-03', /* ... */ 'API-18',
]
```

- 핸들러는 API ID별로 만들고, 목록에 있는 것만 등록한다.
- 목록에 없는 API의 요청은 MSW가 건드리지 않고 실제 서버로 보내게 설정한다. 이 설정의 이름은 MSW 버전마다 다르다. 2.x는 `onUnhandledRequest: 'bypass'`이고, 3.x에서는 `onUnhandledFrame`으로 바뀌었다. 설치한 버전의 문서를 확인한다.
- 실패 시나리오(`?mock=이름`)를 고르면, 이미 연결한 API라도 그 시나리오의 핸들러가 답한다.
- `VITE_USE_MOCK=false`면 MSW를 아예 켜지 않는다. 전체 흐름 연결 확인(계획 9단계)에 쓴다.

### API 하나를 옮길 때의 점검표

- [ ] Swagger에서 경로, 메서드, 요청 필드, 응답 필드, 상태 코드를 `03-api.md`와 비교했다.
- [ ] 성공 응답의 `code`와 `data` 모양이 `mocks/fixtures`의 예시와 같다.
- [ ] 실패 응답이 `{ code, message, fieldErrors }` 모양이다. 입력 오류, 인증 없음, 없는 대상을 하나씩 실제로 만들어 봤다.
- [ ] 다른 곳이 있으면 목록으로 알렸고, 문서와 예시와 `endpoints.js`를 함께 고쳤다.
- [ ] `mockedApis`에서 지우고 화면에서 확인했다.
- [ ] 이 API의 MSW 실패 시나리오와 테스트가 그대로 통과한다.
- [ ] 아래 연결 현황 표를 고쳤다.

## 5. 연결 현황

백엔드 상태는 서산이나 백엔드 담당자가 알려 준 것만 적는다. 추측으로 채우지 않는다.

| API | 설명 | 백엔드 | 프론트 |
| --- | --- | --- | --- |
| API-01 | 회원가입 | main에 있음 (12/12 담당자 확인) | 가짜 |
| API-02 | 로그인 | main에 있음 (12/12 담당자 확인) | 가짜 |
| API-03 | 팝업 목록 | 미확인 | 가짜 |
| API-04 | 팝업 상세 | 미확인 | 가짜 |
| API-05 | 서버 시각 | 미확인 | 가짜 |
| API-06 | 이 팝업에서 내 상태 | 미확인 | 가짜 |
| API-07 | 번호표 발급 | 미확인 | 가짜 |
| API-08 | 현재 입장 번호 | 미확인 | 가짜 |
| API-09 | 입장 | 미확인 | 가짜 |
| API-10 | 예약 제한 시간 시작 | 미확인 | 가짜 |
| API-11 | 시간대와 남은 자리 | 미확인 | 가짜 |
| API-12 | 예약 | 미확인 | 가짜 |
| API-13 | 예약 상세 | 미확인 | 가짜 |
| API-14 | 내 예약 목록 | 미확인 | 가짜 |
| API-15 | 팝업 등록 | 미확인 | 가짜 |
| API-16 | 관리하는 팝업 목록 | 미확인 | 가짜 |
| API-17 | 관리하는 팝업 상세 | 미확인 | 가짜 |
| API-18 | 화면 오류 로그 | 미확인 | 가짜 |

"프론트" 칸은 가짜 → 연결함(날짜) 순으로 바꾼다. 어긋난 곳이 있었으면 한 줄로 덧붙인다.
