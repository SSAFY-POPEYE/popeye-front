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

백엔드 저장소는 프론트 저장소와 다른 폴더에 clone한다. **Claude Code는 백엔드 저장소의 파일을 고치지 않는다.** 아래 명령은 백엔드 담당자가 만든 Windows용 준비 앱(`POPEYE-Local-Setup.exe`)이 하는 일을 Mac 명령으로 옮긴 것이다. 2026-12-15에 Apple Silicon Mac에서 백엔드 `main`(`c3e7fbb`)을 이 순서로 띄웠고, 같은 날 저녁 `main`(`632ceeb`), 12-16 오전 `main`(`1683c24`), 12-16 오후 `main`(`a6d524a`, 대기열 앱 포함), 12-17 `main`(`3627bea`, API-11·12 대기열 연동)으로 다시 띄웠다. 실패하면 추측으로 고치지 말고 오류를 그대로 알린다.

백엔드를 새로 받은 뒤에는 서버를 띄우기 전에 3번(`flyway-dev`)을 다시 돌려 새 스키마를 적용한다 (예: `V9__add_user_role.sql`, 12-16 오후의 `V10__queue_recovery_control.sql`, 12-17의 `V11__retain_reservation_queue_attempts.sql`). 이미 적용됐으면 "No migration necessary"가 나온다.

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

### 대기열 앱 (queue-app, 8081) 띄우기

12-16 오후(`a6d524a`, 백엔드 #77)부터 API-06~10은 core(8080)가 아니라 `queue-app`(8081)에 있다. 12-17(`3627bea`, 백엔드 #79)부터는 API-11·12도 core가 queue-app에 입장 토큰을 확인한다. 줄 서기부터 예약까지 보려면 두 앱을 모두 띄운다. 근거는 백엔드 `docs/api-06-10-queue.md`의 "배포 설정과 검증 범위"다.

```bash
cd <popeye-backend 폴더>

# 1. 두 앱이 서로를 확인하는 내부 비밀값. 한 번만 만든다. 저장소 밖에 둔다
openssl rand -hex 24 > ~/.popeye/local-queue-secret

# 2. core를 이 값과 queue-app 주소와 함께 띄운다 (위 4번의 export에 두 줄 더하고 다시 띄운다)
export QUEUE_INTERNAL_SECRET="$(cat ~/.popeye/local-queue-secret)"
export QUEUE_BASE_URL=http://127.0.0.1:8081
./gradlew :core-app:bootRun

# 3. 다른 터미널에서 queue-app 실행
export JWT_PUBLIC_KEY_PATH="$HOME/.popeye/local-jwt/public.pem"
export REDIS_HOST=127.0.0.1
export REDIS_PORT=6379
export QUEUE_INTERNAL_SECRET="$(cat ~/.popeye/local-queue-secret)"
export QUEUE_CORE_BASE_URL=http://127.0.0.1:8080
export QUEUE_GLOBAL_CAPACITY=10
export QUEUE_POPUP_CAPACITY=5
export QUEUE_CALL_BATCH_SIZE=5
export QUEUE_WORKER_ENABLED=true
export QUEUE_WORKER_INTERVAL=1s
./gradlew :queue-app:bootRun

# 4. 대기열을 연다. 처음 한 번 (응답 200)
curl -i -X POST -H "X-Internal-Secret: $(cat ~/.popeye/local-queue-secret)" \
  http://127.0.0.1:8081/internal/queue/resume
```

- `Started QueueApplication`이 보이면 준비가 끝난 것이다.
- core에 `QUEUE_BASE_URL`이 없으면 API-11·12가 501 `NOT_IMPLEMENTED`를 준다 (백엔드 기본값이 "끔"). 값이 있는데 queue-app이 꺼져 있으면 API-11·12는 503 `SERVICE_BUSY`(`Retry-After: 1`)다. 이미 확정된 예약은 queue-app이 꺼져 있어도 API-12가 200으로 돌려준다.
- 한도와 간격(10, 5, 5, 1s)은 로컬 확인용으로 고른 값이다. 운영 수치는 정해지지 않았다.
- 비밀값이 없거나 한도가 0이면(기본값), 또는 4번을 하지 않으면 API-06~10이 503 `SERVICE_BUSY`(`Retry-After: 1`)를 준다. 화면은 오류 화면 없이 "다시 시도하고 있어요"로 재시도만 한다.
  - 원인이 보이지 않으므로 먼저 `curl -i http://localhost:5173/api/popups/12/queue/status`가 200인지 본다.
- queue-app을 띄우지 않으면 개발 서버 프록시가 502를 준다 (Vite 코드로 확인. 화면에서는 보지 않음). 화면은 같은 재시도 안내만 보인다.
- 정책 시간은 백엔드 설정값이다: 호출 뒤 입장 기한 180초, 입장 뒤 자동 시작 60초, 예약 제한 300초.
- 비밀값은 커밋하거나 공유하지 않는다.

Mac에서 해 보고 알게 된 것 (12-15):

- **JDK 21이 꼭 있어야 한다.** 백엔드 `build.gradle`이 `toolchain 21`로 고정되어 있고 자동으로 받는 설정이 없다. 다른 버전(예: 25)만 있으면 빌드가 실패한다. IntelliJ의 Project Structure → SDKs → Download JDK로 받은 21도 Gradle이 찾는다 (`./gradlew -q javaToolchains`로 확인). 확인: `/usr/libexec/java_home -v 21`.
- **Docker 명령의 위치:** Docker Desktop은 `docker` 명령을 `~/.docker/bin`에 두고 `~/.zprofile`에 PATH를 더한다. 설치 전에 연 터미널에서는 `docker`가 없다고 나오므로 새 터미널을 연다.
- **TTL 형식:** `JWT_ACCESS_TOKEN_TTL`은 초 단위로 쓴다 (`120s`, `1800s`). 화면을 하나씩 볼 때는 `1800s`로 띄웠다.
- **CORS 변수:** `AUTH_CORS_ALLOWED_ORIGINS`(쉼표로 구분한 출처)가 있다. 아래 3절의 프록시를 쓰면 필요 없다.
- **대기열 앱:** `queue-app`은 8081 포트의 별도 앱이다. 12-15 기준 API가 없어 띄우지 않았다. 12-16 오후부터 띄운다 (위 "대기열 앱 띄우기").
- **걸린 시간:** 처음 `bootRun`은 Gradle 9.9.3과 의존성을 받는다. 받은 뒤에는 서버가 3초쯤에 뜬다 (`Started PopeyeBackendApplication in 3.26 seconds`).

### 관리자 리포트까지 볼 때 (12-22)

API-19~22(관리자 리포트)는 core에 있다. 목록과 상세는 지금 설정으로도 열리고, **만들기에는 지표 서버(Prometheus), AI 해석에는 AI 주소가 더 필요하다.** 근거는 백엔드 `docs/admin-report-prometheus.md`와 `deploy/compose.app.yaml`이다.

```bash
# core를 띄우는 터미널에 더한다
export REPORT_PROMETHEUS_URL=http://127.0.0.1:9090/api/v1/query_range
export REPORT_PROMETHEUS_QUERY="$(tr '\n' ' ' < docs/admin-report-prometheus.promql)"
export REPORT_AI_URL=<채팅 완성(chat completions) 형식의 주소>
export REPORT_AI_MODEL=<모델 이름>
export REPORT_AI_TOKEN=<키>      # 커밋하거나 공유하지 않는다
```

- Prometheus는 백엔드가 배포에 쓰는 `prom/prometheus:v3.5.0`을 컨테이너로 띄웠다. 서버를 컨테이너 밖에서 띄우면 수집 대상을 `host.docker.internal:8080`, `host.docker.internal:8081`로 적는다. 수집 간격은 5초로 했다.
- 설정이 없으면 만들기는 502 `METRICS_UNAVAILABLE`("지표를 불러오지 못했어요"). 두 주소가 모두 없으면 AI 해석 다시 받기는 503 `SERVICE_BUSY`이고, 화면은 "접속이 많아 다시 시도하고 있어요"로 계속 다시 보낸다.
- 관리자 계정은 로컬 DB에서 역할을 바꿔 만든다: `UPDATE users SET role='ADMIN' WHERE email='<이메일>';` 바꾼 뒤 다시 로그인한다.

### Windows에서 해 보고 알게 된 것 (12-22, 백엔드 `4f397fd`)

- **시드가 줄바꿈 때문에 실패한다.** `core.autocrlf=true`로 clone하면 `scripts/seed-popups/migrate.sh`가 CRLF로 바뀌어 `flyway-dev`가 `set: Illegal option -`로 끝난다. 백엔드 파일을 고치지 않고, `git archive`로 LF 사본을 저장소 밖에 만들어 그 폴더를 대신 연결했다. 백엔드 `.gitattributes`에 `*.sh text eol=lf`가 있으면 생기지 않는다.
- **3306을 다른 MySQL이 쓰고 있으면** 저장소 밖에 compose 파일을 하나 더 만들어 포트만 바꾼다 (`ports: !override`로 `127.0.0.1:3307:3306`). core의 `DB_URL`도 3307로 바꾼다.
- **제한 시간을 줄여 보기:** queue-app을 `--popeye.queue.call-grace=20s --popeye.queue.booking-duration=30s`로 띄우면 차례 지남과 예약 만료를 1분 안에 볼 수 있다. 로컬 확인용이고 운영 값이 아니다.

## 3. 프론트에서 붙이기

- **API 주소:** `VITE_API_BASE_URL`(기본 `/api`)로 받는다. 개인 설정은 `.env.development.local`에 두고 커밋하지 않는다.
- **기본 경로:** 백엔드의 업무 API도 `/api`로 시작한다 (A-1, 12-15 저녁 백엔드 #63부터). 헬스체크 `/actuator/health`와 Swagger만 루트에 있다. 12-15 낮의 `c3e7fbb`까지는 `/api`가 없었다.
- **개발 서버 프록시:** `vite.config.js`의 `server.proxy`가 `/api`로 시작하는 요청을 경로 그대로 `http://localhost:8080`에 넘긴다. 같은 출처 요청이 되어 CORS 설정 없이 붙는다.
  - `changeOrigin`은 켜지 않는다. 켜면 Host가 8080으로 바뀌어, 서버가 다른 출처 요청으로 보고 CORS 검사를 한다.
  - 배포 환경도 `/api`를 떼지 않고 넘긴다 (E-7). CORS는 E-4에서 정한다.
  - **대기열 경로만 8081로 보낸다 (12-16 오후).** `'^/api/popups/[^/]+/(me|queue|entry)(/|\\?|$)'` 항목을 `'/api'` 앞에 둔다. API-06 `/me`, API-07 `/queue/tickets`, API-08 `/queue/status`, API-09 `/entry`, API-10 `/entry/start`가 여기에 걸린다. 상세, API-11 `/time-slots`, API-12 `/reservations`는 지금처럼 8080이다.
  - Vite는 키가 `^`로 시작하면 정규식으로 보고, 적힌 순서대로 처음 맞는 항목을 쓴다 (Vite 8.4.2 `createProxyContextMatcher`).
  - core는 대기열 경로를 모르는 경로로 보고 401을 준다. 분리하지 않으면 줄 서기에서 로그인 화면으로 간다. 배포에서 나누는 방법은 E-7에서 정한다.
- **백엔드를 띄워야 하는 API:** API-01~05, 13, 14(12-15), API-15~17(12-16 오전), API-06~10과 18(12-16 오후), API-11·12(12-17), 관리자 리포트 ADMIN-01~04(API-19~22, 12-22)는 `mockedApis`에서 뺐다. 가짜로 남은 API는 없다.
  - 기본 설정(`VITE_USE_MOCK=true`)에서도 이 API는 실제 서버로 간다. 백엔드를 띄우지 않으면 로그인·목록·마이페이지·팝업 관리·운영 리포트가 실패 안내로 끝난다. 리포트 화면만 볼 때는 `?mock=admin`을 쓴다.
  - 줄 서기~예약에는 queue-app도 떠 있어야 하고, core는 `QUEUE_BASE_URL`과 함께 띄운다 (2절).
  - 백엔드 없이 화면만 볼 때는 `?mock=` 시나리오를 고르면 모든 API를 MSW가 답한다 (4절).
- **MSW를 끄고 실제 서버로만 보기:** `.env.development.local`에 `VITE_USE_MOCK=false`를 넣고 개발 서버를 다시 띄운다.
- **없는 경로에 주의:** 백엔드는 없는 경로에 404를 주지 않는다. 로그인 전에는 401, 로그인 뒤에는 403을 준다 (6절 4). 12-16 오후(백엔드 #62)부터는 본문이 모두 `{ code, message, fieldErrors }`다.
  - 프록시나 기본 경로가 틀려도 404가 아니라 401이 온다. 로그인이 필요한 API는 로그인 화면으로 가고, 나머지는 실패 안내만 나와서 원인이 잘 보이지 않는다. 먼저 `/api/server-time`이 200인지 본다.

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
- 실패 시나리오(`?mock=이름`)를 고르면, 이미 연결한 API까지 모든 API를 MSW가 답한다 (`handlers.js`의 `allHandlers`). 시나리오는 예시 팝업(501, 502)과 가짜 로그인을 전제로 하기 때문이다. 12-15에 API-04를 목록에서 빼자 대기·예약 시나리오가 "찾을 수 없는 팝업이에요"로 끝나서 이렇게 바꿨다. `?mock=off`로 끄면 다시 실제 서버로 간다.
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

"백엔드" 칸은 로컬에 띄운 `main`의 실제 호출로 확인한 것이다 (12-15 저녁 `632ceeb`, API-15~17은 12-16 오전 `1683c24`, API-06~10·18은 12-16 오후 `a6d524a`, API-11·12는 12-17 `3627bea`, 관리자 리포트는 12-22 `4f397fd`).

| API | 설명 | 백엔드 | 프론트 |
| --- | --- | --- | --- |
| API-01 | 회원가입 | main에 있음 (12-15 호출 확인) | 연결함 (12-15). 낮에는 다름(6절 2), 백엔드가 명세대로 고침 |
| API-02 | 로그인 | main에 있음 (12-15 호출 확인) | 연결함 (12-15). 낮에는 다름(6절 1), 백엔드가 명세대로 고침 |
| API-03 | 팝업 목록 | main에 있음 (12-15 호출 확인) | 연결함 (12-15) |
| API-04 | 팝업 상세 | main에 있음 (12-15 호출 확인) | 연결함 (12-15). 6절 6 참고 |
| API-05 | 서버 시각 | main에 있음 (12-15 호출 확인) | 연결함 (12-15) |
| API-06 | 이 팝업에서 내 상태 | main의 queue-app에 있음 (12-16 호출 확인) | 연결함 (12-16) |
| API-07 | 번호표 발급 | main의 queue-app에 있음 (12-16 호출 확인) | 연결함 (12-16) |
| API-08 | 현재 입장 번호 | main의 queue-app에 있음 (12-16 호출 확인) | 연결함 (12-16) |
| API-09 | 입장 | main의 queue-app에 있음 (12-16 호출 확인) | 연결함 (12-16) |
| API-10 | 예약 제한 시간 시작 | main의 queue-app에 있음 (12-16 호출 확인) | 연결함 (12-16). 화면에서는 API-11을 실제 서버로 옮긴 12-17부터 부른다 (6절 끝) |
| API-11 | 시간대와 남은 자리 | main에 있음 (12-17 `3627bea` 호출 확인). core를 `QUEUE_BASE_URL`로 띄워야 한다. 없으면 501 | 연결함 (12-17) |
| API-12 | 예약 | main에 있음 (12-17 `3627bea` 호출 확인). API-11과 같은 조건 | 연결함 (12-17) |
| API-13 | 예약 상세 | main에 있음 (12-15 호출 확인) | 연결함 (12-15) |
| API-14 | 내 예약 목록 | main에 있음 (12-15 호출 확인) | 연결함 (12-15) |
| API-15 | 팝업 등록 | main에 있음 (12-16 호출 확인) | 연결함 (12-16). 12-15에는 다름(6절 3), 백엔드가 명세대로 고침 |
| API-16 | 관리하는 팝업 목록 | main에 있음 (12-16 호출 확인) | 연결함 (12-16). 12-15에는 다름(6절 7), 백엔드가 명세대로 고침 |
| API-17 | 관리하는 팝업 상세 | main에 있음 (12-16 호출 확인) | 연결함 (12-16) |
| API-18 | 화면 오류 로그 | main에 있음 (12-16 호출 확인) | 연결함 (12-16) |
| ADMIN-01~04 | 관리자 리포트 목록, 만들기, 상세, AI 해석 다시 받기. 백엔드 번호는 차례로 API-19~22 (`06` C-2·F-72) | main에 있음 (12-22 `4f397fd` 호출 확인). 만들기는 지표 서버, 해석은 AI 주소가 있어야 한다 (2절) | 연결함 (12-22). 모양이 임시 계약과 같아 화면 코드는 고치지 않음 |

관리자 화면은 로그인 응답의 `member.role`이 `ADMIN`일 때만 열린다. 실제 백엔드로 볼 때는 로컬 DB에서 테스트 계정의 역할을 `ADMIN`으로 바꿔야 하고(백엔드 `docs/api-02-login.md`), 백엔드 없이 볼 때는 `?mock=admin`으로 MSW가 관리자 로그인을 준다.

"프론트" 칸은 가짜 → 연결함(날짜) 순으로 바꾼다. 어긋난 곳이 있었으면 한 줄로 덧붙인다. "연결함"은 `mockedApis`에서 지운 뒤에 적는다.

## 6. 어긋난 곳 (12-15, 9단계)

MSW를 끄고(`VITE_USE_MOCK=false`) 개발 서버 프록시로 로컬 백엔드에 붙여 찾았다. 고치지 않았다. 누구에게 맞출지는 `06-open-questions.md` C-14~C-17에서 정한다.

12-15 저녁 백엔드 `632ceeb`로 다시 확인한 결과: **1, 2는 풀렸다** (백엔드가 최신 노션 명세대로 고침). 3, 4, 5, 6은 그대로이고, 7이 새로 생겼다.

12-16 오전 백엔드 `1683c24`(PR #69·#71·#73)로 다시 확인한 결과: **3, 7도 풀렸고 API-17이 생겼다.** 4는 API-06~10·18에만 남았고, 5, 6은 그대로다. 결과는 6절 끝의 "12-16" 표에 있다.

12-16 오후 백엔드 `a6d524a`(PR #62·#75·#77)로 다시 확인한 결과: **4가 풀렸다.**

- API-06~10(queue-app)과 API-18이 생겼다. 남은 없는 경로도 본문이 `{ code, message, fieldErrors }`다.
- 5는 API-11·12에 그대로 남았다. 입장 토큰이 있어도 501이다.
- 6은 다시 보지 않았다.
- 결과는 6절 끝의 "12-16 오후" 표에 있다.

| # | API | 실제 서버 | 예시(`mocks/fixtures`)와 명세 | 화면에서 본 것 |
| --- | --- | --- | --- | --- |
| 1 | (풀림) API-02 로그인 | 200 `{ accessToken, member: { memberId: 36, name } }`. `code`·`data` 껍데기가 없다. `memberId`가 숫자. `tokenType`, `expiresInSeconds`, `member.role`이 없다 | 200 `{ code: 'LOGIN_COMPLETED', data: { accessToken, tokenType, expiresInSeconds, member: { memberId: '101', name, role } } }` | 서버는 200인데 "처리하지 못했어요". 로그인되지 않는다. 로그인이 필요한 화면은 모두 볼 수 없다. `role`이 없으면 관리자 화면 가드(`requiresAdmin`)도 판단할 수 없다 |
| 2 | (풀림) API-01 회원가입 | 201 `{ memberId: 36 }`. 껍데기가 없고 숫자 | 201 `{ code: 'SIGNUP_COMPLETED', data: { memberId: '101' } }` | 서버는 201로 계정을 만들었는데 "처리하지 못했어요". 같은 이메일로 다시 보내면 서버는 409 `EMAIL_DUPLICATED`를 준다 (curl로 확인) |
| 3 | API-15 팝업 등록 | 201·200 `{ popupId: '636' }`. 껍데기와 `createdAt`이 없다. 같은 키에 다른 본문은 409 `IDEMPOTENCY_KEY_CONFLICT`. `REQUEST_IN_PROGRESS`는 없다 | 201 `{ code: 'POPUP_CREATED', data: { popupId, createdAt } }`, 409 `IDEMPOTENCY_KEY_REUSED`, 409 `REQUEST_IN_PROGRESS` | 12-15 저녁 화면에서 봄: 서버는 201로 등록했고, 화면은 "등록 결과를 확인하지 못했어요. 목록에서 확인해 주세요"와 관리 목록 링크를 보여 준다 (`useCreateHostPopup.js`가 `code`가 다르면 결과를 믿지 않음). 목록에는 한 번만 들어가 있었다. 낮에 코드만 보고 "처리하지 못했어요"라고 적었던 것은 틀렸다 |
| 4 | (풀림, 12-16 오후 #62) 없는 경로 | 로그인 전 401 `UNAUTHORIZED`, 로그인 뒤 403 `FORBIDDEN` (`anyRequest().denyAll()`). 다만 `GET /host/popups`는 405, `GET /host/popups/{id}`는 404이고 본문이 Spring 기본 모양 `{ timestamp, status, error, path }`이다 | 명세에 없음. 실패 본문은 `{ code, message, fieldErrors }` | API-06~10, 16~18이 생기기 전까지 생긴다. 로그인한 화면에서의 동작은 못 봤다 |
| 5 | API-11, 12 | 501 `NOT_IMPLEMENTED` (입장 토큰 검증 연결 전) | 명세에 501 없음 | 대기열이 없어 예약 화면까지 갈 수 없다 |
| 6 | API-04 상세 | `timeSlots`에 이미 시작한 시간대도 들어 있다 (팝업 12: 148개 중 5개, 14:29 기준) | 명세에 규칙 없음 (C-10) | 화면은 받은 대로 보여 준다 (12.15 12:00–12:30 등) |
| 7 | API-16 관리 목록 (12-15 저녁 새로 생김) | 200 `HOST_POPUP_LIST`. 항목이 API-03과 같은 7개 필드라 `createdAt`이 없다. `status`는 `UPCOMING`·`OPEN`·`SOLD_OUT`만 쓰고 `ENDED`가 없다 (운영이 끝난 팝업도 같은 규칙으로 판정. 백엔드 `docs/api-16-host-popup-list.md`) | 항목에 `createdAt`, 운영이 끝나면 `status: 'ENDED'` | `createdAt`은 화면이 쓰지 않아 영향 없음. 운영이 끝난 팝업은 앞으로의 시간대가 없어 서버 규칙상 `SOLD_OUT`이 되므로, "운영 종료" 대신 "매진"으로 보일 것이다 (백엔드 문서와 `hostFormat.js`로 추론. 끝난 팝업이 없어 화면에서는 못 봄) |

12-15 저녁 재확인에서 같았던 것: API-01, 02, 03, 04, 05, 13, 14의 성공 모양(`scratchpad` 비교 스크립트로 필드 단위 비교), 실패 응답(중복 가입 409, 입력 오류 400과 `fieldErrors`, 틀린 비밀번호 401 `LOGIN_FAILED`, 토큰 없는 401, 없는 팝업 404, 다른 회원의 예약 404), 회원가입 비밀번호 규칙(15가지 입력으로 화면 검사와 서버 결과가 같음, `06` F-15). API-15의 같은 키·같은 본문 재전송은 200과 같은 `popupId`다.

같은 것: API-03, 04, 05, 13, 14의 성공 모양. 모든 API의 실패 본문 `{ code, message, fieldErrors }`(4의 405·404 제외). API-15의 `fieldErrors` 경로(`timeSlots[0].endsAt`). 401의 `WWW-Authenticate: Bearer`. 조회 응답의 `Cache-Control: no-store`.

화면에서 본 것 (MSW 끔, 로그인 안 함):

| 화면 | 결과 |
| --- | --- |
| 팝업 목록 | 실제 팝업이 나온다 |
| 팝업 상세 (오픈 전, 직접 등록한 636) | 서버 시각으로 남은 시간을 세고, 14:33에 새로고침 없이 "예약 중"으로 바뀌며 상세를 다시 조회했다 |
| 팝업 상세 (예약 중, 12) | "로그인하고 줄 서기"가 나온다 |
| 회원가입, 로그인 | 1, 2번 때문에 "처리하지 못했어요" |
| 대기, 마이페이지, 예약 완료, 팝업 등록 | `/login?redirect=…`로 간다. 로그인한 뒤의 동작은 1번 때문에 확인하지 못했다 |
| 로그인 만료(401 → 로그인 → 보던 화면) | 1번 때문에 확인하지 못했다 |

화면에서 본 것 (12-15 저녁 `632ceeb`, MSW 끔, 로그인함). 날짜가 넘어가 12-16 오전까지 이어서 봤다:

| 화면 | 결과 |
| --- | --- |
| 회원가입 | 한글이 든 비밀번호는 칸 아래 "한글과 공백은 쓸 수 없어요". 맞게 고치면 가입되고 로그인 화면에 "가입했어요. 로그인해 주세요" |
| 로그인 | 목록으로 간다. `?redirect=/my`면 마이페이지로 돌아간다. 메뉴가 마이페이지·로그아웃으로 바뀐다 |
| 팝업 상세 (예약 중, 12) | API-06이 403이어도 화면은 그대로이고 "줄 서기"가 나온다 |
| 줄 서기 (API-07 없음) | 403 `FORBIDDEN`. 보던 내용을 지우지 않고 "처리하지 못했어요"를 띄운다 |
| 대기 화면 주소 직접 열기 | API-06이 403이라 팝업 상세로 돌아간다. 안내는 없다 (`useQueueFlow.js`의 "다시 보내지 않는 실패면 상세로". C-15) |
| 마이페이지 | 예약이 없으면 "아직 예약이 없어요". 시드 예약이 있는 계정은 예약 한 건이 나온다 |
| 예약 완료 (시드 예약) | 예약 번호, 팝업, 장소, 방문 날짜와 시간대가 나온다 |
| 팝업 등록 | 6절 3. "등록 결과를 확인하지 못했어요. 목록에서 확인해 주세요" |
| 관리 목록 | 등록한 팝업이 등록 시각 내림차순으로 나온다 |
| 관리 상세 (API-17 없음) | 404 Spring 기본 본문. "팝업 정보를 불러오지 못했어요"와 다시 시도 버튼 |
| 로그인 만료 (서버를 `JWT_ACCESS_TOKEN_TTL=120s`로 띄움) | 로그인하고 약 2분 50초 뒤 마이페이지에서 "내가 등록한 팝업 보기"를 누르자 API-16이 401 → `/login?redirect=/host/popups` → 다시 로그인하자 관리 목록으로 돌아왔다. 서버는 만료 뒤 30초까지 토큰을 받아 준다 (백엔드 `api-02-login.md`) |

기본 설정(`VITE_USE_MOCK=true`)에서 섞어 쓸 때 (API-01~05, 13, 14는 실제 서버, 나머지는 MSW):

| 확인 | 결과 |
| --- | --- |
| 목록·상세 | 실제 서버. 관리 목록은 MSW(예시 팝업 501) |
| 실제 팝업 12에서 줄 서기 | MSW가 번호표를 주고 대기 → 입장까지 간다 |
| 실제 팝업 12의 예약 화면 | MSW API-11이 404 `POPUP_NOT_FOUND`(MSW는 예시 팝업만 앎) → API-06을 다시 확인(MSW `ENTRY_GRANTED`) → 시간대가 비어 있고 안내가 없다. 섞어 쓸 때만 생기는 일이라 고치지 않았다 (`06` F-70) |
| `?mock=ticket-busy` (팝업 502) | 처음에는 "찾을 수 없는 팝업이에요"로 끝났다 (API-04가 실제 서버로 감). 시나리오를 고르면 모든 API를 MSW가 답하게 바꾼 뒤 "접속이 많아 다시 시도하고 있어요" → 대기 화면으로 갔다 |
| `?mock=reserve-timeout-saved` | 시간 초과 뒤 결과를 확인해 예약 완료 화면(`PE-MOCK-20001`)으로 갔다 |
| `?mock=busy` | 목록이 "목록을 불러오지 못했어요"와 다시 시도 버튼으로 끝났다 (시나리오 처리를 바꾸기 전에 확인. 바꾼 뒤에는 다시 보지 않음) |
| `?mock=off` | 다시 실제 서버 목록이 나온다 |

12-16 오전 백엔드 `1683c24`로 확인한 것 (API-15~17을 `mockedApis`에서 뺀 기본 설정, 백엔드 켬):

| 확인 | 결과 |
| --- | --- |
| API-15 응답 (비교 스크립트) | 201 `{ code: 'POPUP_CREATED', data: { popupId, createdAt } }`. 예시와 같다. 같은 키·같은 본문은 200과 같은 결과, 같은 키·다른 본문은 409 `IDEMPOTENCY_KEY_REUSED` |
| API-16 응답 | 항목에 `createdAt`이 있다. 예시와 같다. 테스트 팝업 639의 운영 종료 시각을 로컬 DB에서 과거로 바꾸자 `ENDED` |
| API-17 응답 | 200 `HOST_POPUP_DETAIL`. 예시와 같다. 남의 팝업·없는 팝업 404 `POPUP_NOT_FOUND`, 토큰 없이 401, 잘못된 ID 400 |
| 팝업 등록 화면 | 실제 서버로 등록하고 관리 상세(643)로 갔다 |
| 관리 목록 | 실제 데이터. 팝업 639가 "운영 종료"로 보인다 |
| 관리 상세 | 642·639가 실제 데이터로 나온다 (639는 "운영 종료"). 남의 팝업(12)은 "찾을 수 없는 팝업이에요"와 관리 목록 링크. 다만 처음 두 번 열었을 때(12, 그리고 `?mock=host-popup-not-found`의 501)는 2초쯤 "팝업 정보를 불러오지 못했어요"가 보였고, 그 뒤 세 번은 0초부터 "찾을 수 없는 팝업이에요"였다. 원인은 찾지 못했다 |
| `?mock=host-create-in-progress` | 409 `REQUEST_IN_PROGRESS` → 다시 보내지 않고 "등록 결과를 확인하지 못했어요. 목록에서 확인해 주세요" |
| `?mock=host-create-timeout` | 10초 시간 초과 → 같은 안내. 등록하기를 다시 누르자 같은 키로 보내 관리 상세(MSW 9002)로 갔다 |
| `?mock=off` | 다시 실제 서버의 관리 목록 |

12-16 오후 백엔드 `a6d524a`로 확인한 것. 호출은 core(8080)와 queue-app(8081)에 직접 했고(17:24, scratchpad 확인 스크립트), 화면은 API-06~10·18을 `mockedApis`에서 뺀 기본 설정에서 봤다(22:00~22:07).

| 확인 | 결과 |
| --- | --- |
| API-06·07 응답 | `data` 5개 키, `ticket` 5개 키, `entry` 10개 키. 예시와 같다. ID는 UUID 문자열, 번호는 정수, 시각은 초 단위에 `+09:00` |
| API-07 | 처음 201, 다시 200과 같은 번호표. 오픈 전 팝업(642) 403 `QUEUE_NOT_OPEN`, 입장한 뒤 409 `ALREADY_ENTERED`, 잘못된 ID 400(`fieldErrors`의 `popupId`), 없는 팝업 404 `POPUP_NOT_FOUND` |
| API-08 | 200 `QUEUE_STATUS` 3개 키. `Cache-Control: public, max-age=0, s-maxage=1, must-revalidate`. `Authorization`을 붙여도 결과가 같고 쿠키를 만들지 않는다. `observedAt`은 요청마다가 아니라 작업자가 돌 때(1초) 바뀐다 |
| API-09 | 200 `ENTRY_GRANTED`. 다시 보내도 같은 `entryId`·`enteredAt`. 남의 번호표 403 `NO_TICKET`, `ticketId`가 숫자면 400 |
| API-10 | 입장 토큰 없이 403 `NOT_ENTERED`. 토큰을 붙이면 200 `ENTRY_STARTED` 5개 키(`remainingSeconds` 300). 2초 뒤 다시 부르면 `expiresAt`은 같고 298 |
| 대기열을 열기 전 | 503 `SERVICE_BUSY`, `Retry-After: 1`, `Cache-Control: no-store` |
| API-11 | 유효한 입장 토큰을 붙여도 501 `NOT_IMPLEMENTED` |
| API-18 | 202 `CLIENT_ERROR_ACCEPTED`. 같은 이벤트를 다시 보내도 202. 잘못된 `errorType` 400(`fieldErrors`), 16KiB 넘으면 413 `PAYLOAD_TOO_LARGE`, `text/plain`이면 415 `UNSUPPORTED_MEDIA_TYPE` |
| 없는 경로 | 로그인 전 401, 로그인 뒤 403. 본문은 `{ code, message, fieldErrors }`. 잘못된 관리 팝업 ID(`/api/host/popups/abc`)는 400 |
| 프록시 (curl, 개발 서버 거침) | `/queue/status`는 queue-app의 공개 캐시 헤더. `/me`(토큰 없음)는 queue-app의 401. `/time-slots`는 core의 401. 상세와 서버 시각은 core |
| 줄 서기 (팝업 53, 계정 A) | API-06 → API-07 201 → 대기 화면("내 번호 1", "현재 입장 번호 0", "내 차례까지 1번") → 1초쯤 뒤 호출 → API-09 → 3초 안에 예약 화면 |
| 예약 화면 | MSW API-11이 404 → API-06 다시 확인 → 시간대가 빈 채 "방문 시간대를 골라 주세요"로 멈춘다 (F-70, 안내 없음). 요청은 다섯 번에서 멈추고 15초 동안 늘지 않았다 |
| 예약 제한 시간 | API-10은 부르지 않았다. 시간대 목록이 처음 그려질 때 부르게 되어 있다 (C-8). 대신 입장 60초 뒤 `autoStartsAt`에 API-06을 다시 불러 서버 기한을 받고 04:56부터 셌다 |
| 예약 화면 새로고침 | 예약 화면에 남고 남은 시간이 이어졌다 (04:48) |
| 대기 화면 주소 직접 열기 (입장한 상태) | 예약 화면으로 갔다 |
| 0초 | API-06 → `ENTRY_EXPIRED` → "예약 시간이 끝났어요" 창 → 확인 → 상세에 만료 안내와 "다시 줄 서기" |
| 다시 줄 서기 (만료 뒤) | API-07에 `requeueFromTicketId` → 201, 새 번호 2 → 대기 → 입장 → 예약 화면 |
| TURN_MISSED (팝업 74, 계정 B. curl로 번호표만 받고 3분 넘김) | 상세는 "줄 서기"다 (상세는 API-06을 예약함·시간 만료에만 쓴다, C-9). 누르면 API-07 409 `TURN_MISSED` → API-06 → 대기 화면 "이미 지나간 번호예요", "지나간 내 번호 1" → 다시 줄 서기 → 201 → 입장 → 예약 화면 |
| 요청 헤더 (페이지의 `fetch`를 감싸 헤더 이름만 기록) | API-08: 헤더 없음, `credentials: omit`. API-07·09: `authorization`, `content-type`. API-11: `authorization`, `x-entry-token`. API-18: `content-type`만 |
| API-18 | 페이지에서 확인용 오류를 던지자 202. core 로그에 `client_error`(`SCRIPT_ERROR`, `pagePath` `/popups/53/reserve`)가 남았다 |
| `?mock=ticket-busy` (팝업 502) | 503 세 번 동안 "접속이 많아 다시 시도하고 있어요" → 201 → MSW 대기 화면 |
| `?mock=reserve-timeout-saved` (팝업 502) | "예약하고 있어요" → 시간 초과 → 결과 확인 → 예약 완료(`PE-MOCK-20001`) |
| `?mock=off` | API-06이 다시 실제 queue-app으로 갔다 (팝업 53 `NOT_QUEUED`) |

확인하지 못한 것:

- queue-app이 꺼졌을 때의 화면 (Vite 코드로 502라고 판단)
- `VITE_USE_MOCK=false`에서 실제 API-11 501을 받은 예약 화면
- 화면의 `QUEUE_NOT_OPEN` (오픈 전에는 버튼이 잠겨 요청하지 않는다)

로컬 DB와 Redis에 만든 것:

- 테스트 계정 4개 (`probe-*@example.com`, `ui-*@example.test`)
- 팝업 12·53·74의 번호표와 입장

12-17 백엔드 `3627bea`(PR #79, API-11·12 대기열 연동)로 확인한 것. 호출은 core(8080)와 queue-app(8081)에 직접 했다 (10:14~10:20, scratchpad 확인 스크립트, 팝업 53·74·142. 53은 스크립트가 API-10에 입장 토큰을 빠뜨려 다시 돌렸다). 화면은 API-11·12를 `mockedApis`에서 뺀 기본 설정에서 봤다 (11:22~11:33). core는 `QUEUE_BASE_URL=http://127.0.0.1:8081`로, queue-app은 2절의 한도로 띄웠다.

| 확인 | 결과 |
| --- | --- |
| API-11 (시작 전) | 200 `TIME_SLOT_LIST`. 명세대로 제한 시간 시작 전에도 조회된다 |
| API-11 (시작 뒤) | 200. `data` 4개 키, 시간대 5개 키가 예시와 같다. ID는 문자열, 시각은 `+09:00`. `observedAt`은 마이크로초까지 있다(`10:19:11.831615+09:00`) |
| API-12 (시작 전) | 409 `ENTRY_NOT_STARTED` |
| API-12 | 처음 201 `RESERVATION_CONFIRMED`, 5개 키가 예시와 같다(`createdAt`도 마이크로초). 같은 키로 다시 200과 같은 예약. 새 키로 다른 시간대를 보내도 200과 기존 예약(시간대 그대로). 같은 키로 다른 시간대 409 `IDEMPOTENCY_KEY_REUSED`. 입장 토큰 없음·남의 토큰 403 `NOT_ENTERED` |
| 예약 뒤 | API-06 `RESERVATION_CONFIRMED`(예약 ID 같음), API-13 200. API-11은 403 `NOT_ENTERED` (명세에 없음, `06` F-78) |
| queue-app을 끄고 | API-11·12 503 `SERVICE_BUSY`, `Retry-After: 1`. 이미 확정된 예약은 같은 키·새 키 모두 200, API-13 200. 다시 켜고 503을 받았던 같은 키로 보내자 201 |
| 캐시 헤더 | 모든 응답 `Cache-Control: no-store` |
| 줄 서기 → 예약 화면 (팝업 173, 계정 1) | API-07 → API-08 두 번 → API-09 → API-11 200 → API-10 200 (API-11 바로 뒤). 시간대가 날짜별로 나오고 남은 시간이 04:59부터 줄었다. F-70의 멈춤이 없어졌다 |
| 예약 화면 새로고침 | 예약 화면에 남고 남은 시간이 이어졌다 (04:49 → 04:45) |
| 두 탭에서 다른 시간대로 예약 | 첫 탭 12.19 11:00 → 201 → 완료(예약 6). 두 번째 탭 12.20 14:00 → API-12 200 → 완료 화면에 먼저 잡힌 12.19 11:00. 고른 시간대로 바뀌었다는 표시는 없다 |
| 완료 뒤 뒤로 가기 | 상세. 아래에 "이미 예약한 팝업이에요"와 "내 예약 보기" |
| 예약한 뒤 예약·대기 화면 주소 직접 입력 | 완료 화면 |
| 예약 뒤 API-11 (F-78) | 화면은 부르지 않았다 (403 없음) |
| queue-app을 끄고 예약하기 (팝업 183, 계정 2) | API-12 503이 약 1초 간격으로 28번. 그동안 "접속이 많아 다시 시도하고 있어요 / 화면을 그대로 두세요", 버튼은 "예약하고 있어요"로 잠김. 고른 시간대와 목록은 그대로. 다시 켜자 201 → 완료(예약 7). 재시도 중에 페이지의 `fetch`를 감싸 본 API-12 요청은 모두 같은 `Idempotency-Key`와 본문이고 `X-Entry-Token`이 있었다 |
| `?mock=slots-sold-out` | "매진됐어요" |
| `?mock=reserve-in-progress` | 결과 확인 → 완료(`PE-MOCK-20001`) |
| `?mock=entry-not-started` | API-10 → 같은 제출을 다시 보냄 → 완료 |
| `?mock=reserve-timeout-saved` | 시간 초과 → 결과 확인 → 완료 |
| `?mock=off` | 실제 서버 목록. 시나리오를 바꿀 때는 사이에 `?mock=off`를 거쳐야 한다. 그러지 않으면 앞 시나리오의 가짜 예약이 남아 바로 완료 화면으로 간다 |
| 5분 만료 (팝업 214, 계정 3) | 00:00에 API-06 → "예약 시간이 끝났어요" 창 → 확인 → 상세에 "예약 시간이 끝났어요. 예약하려면 다시 줄을 서 주세요"와 "다시 줄 서기" |

확인하지 못한 것:

- 실제 서버의 `SLOT_SOLD_OUT`·`POPUP_SOLD_OUT` (남은 자리가 8~24라 직접 채우기 어렵다)
- 실제 서버의 시간 초과, `REQUEST_IN_PROGRESS` (`06` F-79)
- `VITE_USE_MOCK=false`인 개발 서버

로컬 DB와 Redis에 만든 것:

- 테스트 계정 9개 (`check-*@example.com` 6개, `screen-*@example.com` 3개)
- 예약 5개 (ID 3~7, 팝업 74·142·173·183)
- 팝업 53·74·142·173·183·214의 번호표와 입장

12-22 백엔드 `4f397fd`로 확인한 것. Windows에서 크롬(1280px)으로 새 디자인(`dev` `722c9b5`)의 화면을 봤다.

전체 흐름 (`VITE_USE_MOCK=false`, 회원 3명, 한 번에 2명 입장, 시간대마다 정원 1건):

| 확인 | 결과 |
| --- | --- |
| 가입, 로그인 | 됨. 가입된 이메일은 "이미 가입된 이메일이에요". 서버가 400으로 거절한 이메일과 이름(101자)은 그 칸 아래에 이유가 나오고 입력한 값이 남았다. 틀린 칸으로 초점이 옮겨 가지는 않는다 (디자인을 바꾸기 전과 같은 코드) |
| 팝업 등록 | 정원 20000은 400 → 틀린 시간대 두 줄에 "1~10000 사이의 정수가 필요해요." 고쳐서 등록됨 |
| 오픈 | 상세를 열어 둔 세 명 모두 새로고침 없이 "줄 서기"가 켜졌다 |
| 대기 | 3번은 새로고침해도 번호가 그대로였고, 자리가 나자 자동으로 입장했다. 예약 화면 주소를 직접 열면 대기 화면으로 간다 |
| 자리 경쟁 | 한 자리를 둘이 고르면 한 명만 완료. 다른 한 명은 "방금 마감된 시간대예요"를 보고 다른 시간대로 예약했다. 마지막 한 명은 "매진됐어요" (12-17에 못 본 `SLOT_SOLD_OUT`) |
| 예약 만료, 차례 지남 | "예약 시간이 끝났어요" 창(Esc로 닫히지 않음) → 다시 줄 서기 → 입장. "이미 지나간 번호예요". 제한 시간을 30초와 20초로 줄여서 봤다 |

관리자 리포트 (ADMIN-01~04를 뺀 기본 설정, Prometheus v3.5.0, AI는 정해진 답을 주는 대역 서버):

| 확인 | 결과 |
| --- | --- |
| 만들기 | 줄 서기와 예약 요청을 2분 30초 보낸 구간(14:52~14:55) → 201 → 상세로 이동 → "분석하고 있어요" → 7초 뒤 새로고침 없이 AI 해석 표시 |
| 숫자 표 | 3줄. 번호표 요청 207(보낸 것은 210. `increase()`가 어림한 값이라 조금 다르다). 대기 인원, 현재 입장 번호, 매진 응답 수는 모두 `null`이라 "–", 대기 인원 차트도 "–" (`06` C-18) |
| 표에 없는 숫자가 든 답 | "표와 다른 숫자가 있어요" |
| AI가 500을 줌 | "AI 해석을 받지 못했어요" → 다시 받기 → 완료 |
| 요청이 없던 구간 | 422 → "이 구간에는 기록이 없어요" |
| 지표 설정 없음, 메모 65,535바이트 초과 | 502 → "지표를 불러오지 못했어요". 400 → 메모 칸 아래에 이유 |
| 일반 회원, 없는 리포트 | "찾을 수 없는 페이지예요", "찾을 수 없는 리포트예요" |
| `?mock=admin` → `?mock=off` | 백엔드 없이 예시 리포트가 열림 → 가짜 토큰을 실제 서버가 거절해 로그인 화면으로 간다 |

확인하지 못한 것:

- 실제 AI의 답 (형식, 걸리는 시간, 품질)
- 크롬이 아닌 브라우저, 실제 휴대폰

확인용 DB와 Redis는 따로 띄운 컨테이너라 끝난 뒤 모두 지웠다.
