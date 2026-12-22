# 교육장 PC로 하는 전원 예약 부하 테스트

정원 5만 명인 시험 팝업(시간대 5개 × 1만 명)을 만들고, 가상 사용자 전원이 줄 서기 → 대기(2초 폴링) → 입장 → 예약까지 한 번씩 한다. 정원이 남으므로 **인원 수와 확정 예약 수가 같아야** 통과다.

- 계획과 판정 기준의 이유: `docs/plans/2026-12-22-step-11-pc-load-test.md`
- 번호표 발급만 재는 시험(LT-01)은 백엔드 저장소의 `load-tests/`에 있다.

| 파일 | 어디서 | 하는 일 |
| --- | --- | --- |
| `tools/plan.mjs` | 조정 PC (Node 필요) | 시험 팝업 만들기, 계정을 PC별로 나누기, 시작 시각 고정 |
| `run-pc.ps1` | 발생기 PC | 준비 검사, k6 실행, CPU·메모리 기록 |
| `scenarios/journey.js`, `lib/` | 발생기 PC | 사용자 한 명의 흐름 |
| `tools/merge.mjs` | 조정 PC | 결과를 합쳐 판정 |

## 0. 시작 전에 허락과 준비

- [ ] **SSAFY 교육장 담당의 허락.** 외부로 초당 2만 건을 보낸다. 허락 전에는 PC 1대(P0, P1)까지만 한다
- [ ] (이준희) 계정 5만 개와 토큰: 백엔드 `load-tests/loadtest.py prepare`. 결과 파일은 `[{ "memberId", "accessToken" }]` 모양이다
- [ ] (이준희) 시험용 JWT 수명. 토큰을 모두 받는 시간 + 시험 시간보다 길어야 한다
- [ ] (이준희) 대기열 한도(동시 입장 2,000, 1초에 150명 호출 제안)와 worker 켜기. 200 / 50이면 4만 명에 약 44분이 걸린다
- [ ] (박장한) 대상 주소, WAF의 IP당 요청 제한 여부, 시험 시간의 서버 지표

## 1. 조정 PC에서 한 번

1. k6 2.4.0을 받는다. [공식 릴리스](https://github.com/grafana/k6/releases/tag/v2.4.0)의 `k6-v2.4.0-windows-amd64.zip`을 풀어 `k6.exe`를 `loadtest/bin/`에 둔다.
2. 이 PC에는 저장소와 Node가 있어야 한다. `npm install`은 필요 없다.

## 2. 발생기 PC마다 한 번

- [ ] PC에 번호(1~8)를 붙인다. 번호가 겹치면 같은 계정을 두 번 쓴다
- [ ] 유선 랜을 연결하고 Wi-Fi를 끈다
- [ ] `loadtest` 폴더를 통째로 복사한다 (`bin/k6.exe` 포함, `data/`와 `results/`는 뺀다). Node, Git, 설치는 필요 없다
- [ ] Chrome, IDE, Docker Desktop을 끈다. Windows 업데이트를 일시 중지한다
- [ ] 절전을 끄고 전원을 고성능으로 바꾼다

```powershell
powercfg /change standby-timeout-ac 0
```

```powershell
powercfg /setactive SCHEME_MIN
```

- [ ] (권장) **관리자 PowerShell**에서 포트 범위를 넓힌다. 기본은 16,384개다. 서버가 죽어 재연결이 몰릴 때 모자랄 수 있다

```powershell
netsh int ipv4 set dynamicport tcp start=10000 num=55535
```

V3는 끄지 않는다. PC 시계도 맞추지 않아도 된다. 실행할 때 서버 시각(API-05)과의 차이를 재서 보정한다.

## 3. 단계

| 단계 | `--run` | `--pcs` | `--users` |
| --- | --- | --- | --- |
| P0 스크립트, 중단 연습 | p0 | 1 | 100 |
| P1 PC 한 대의 한계 | p1 | 1 | 5000 |
| P2 | p2 | 2 | 10000 |
| P3 | p3 | 4 | 20000 |
| P4 목표 | p4 | 8 | 40000 |
| P5 정원 채우기 (선택) | p5 | 8 | 50000 |

대당 5,000명은 i7-11700, 32GB PC에서 재서 정했다 (k6 메모리 2.4GB, 12-22). 같은 PC에서 가짜 서버와 함께 1만 명을 돌리면 CPU가 100%가 되어 무효였다.

한 단계가 통과해야 다음으로 간다. 시작 시각을 20분 간격으로 두고 **계획을 한꺼번에 만들어 한 번에 복사**하면 PC를 오가는 횟수가 준다. 앞 단계가 실패하면 뒤 단계는 실행하지 않는다.

## 4. 실행마다

1. **조정 PC:** 계획을 만든다. 팝업이 실제로 등록된다. `--start`는 오늘의 한국 시각이고, 복사할 시간을 넉넉히 둔다.

   ```powershell
   node loadtest/tools/plan.mjs --run p4 --target https://<주소> --accounts <계정 파일> --users 40000 --pcs 8 --start 15:30
   ```

   대기열 설정이 2,000 / 150이 아니면 `--capacity`, `--batch`를 붙인다. 설정값에 비해 최대 시간이 짧으면 만들지 않고 알려 준다. 최대 시간은 `--max-min`(기본 10분)이다.

2. **복사:** `loadtest/data/p4/pc-N` 폴더를 N번 PC의 같은 위치에 둔다. 로그인 토큰이 들어 있으니 자기 번호 것만 옮긴다.

3. **발생기 PC:** `loadtest` 폴더에서 검사한다. "막힘"이 있으면 실행되지 않는다. "주의"는 실행되지만 결과가 무효가 될 수 있다.

   ```powershell
   powershell -ExecutionPolicy Bypass -File run-pc.ps1 -Run p4 -Pc 3 -Check
   ```

4. **발생기 PC:** 시작 시각 1분 전까지 실행한다. 먼저 켜도 정해진 시각에 함께 시작한다.

   ```powershell
   powershell -ExecutionPolicy Bypass -File run-pc.ps1 -Run p4 -Pc 3
   ```

5. **모으기:** 각 PC의 `results/p4/pc-N` 폴더를 조정 PC의 `loadtest/results/p4/` 아래로 복사한다.

6. **조정 PC:** 판정한다. 결과는 `results/p4/report.md`에도 남는다.

   ```powershell
   node loadtest/tools/merge.mjs p4
   ```

## 5. 중단

- **수동:** 각 PC의 실행 창에서 `Ctrl+C`. 그때까지의 결과는 남고 판정은 "무효"가 된다.
- **자동:** 시작 60초 뒤부터 그 PC의 요청 90% 이상이 실패하면 멈춘다 (종료 코드 99). 최대 시간이 지나면 끝난다.
- 서버 쪽에서 이상을 보면 말로 알리고 모든 PC에서 `Ctrl+C`를 누른다.

## 6. 판정 읽기

| 판정 | 뜻 | 할 일 |
| --- | --- | --- |
| 무효 | 부하를 제대로 내지 못했다 (빠진 PC, 늦은 출발, CPU 80%·메모리 90% 초과) | PC를 고치고 다시 한다. 서버 결과로 쓰지 않는다 |
| 실패 | 부하는 냈지만 기준에 못 미쳤다 | 이유와 서버 지표를 함께 기록한다. 첫 실패는 기준선이다 |
| 통과 | 모두 만족 | 다음 단계 |

첫 줄 서기는 재시도로 성공해도 실패로 센다. "응답 없음"의 숫자는 [k6 오류 코드](https://grafana.com/docs/k6/latest/javascript-api/error-codes/)다. 1210이나 1213이 많으면 PC의 포트가 모자란 것인지 먼저 본다.

DB의 예약 건수, 회원당 1건, 정원 초과는 백엔드가 따로 대조한다.

## 7. 끝난 뒤

- [ ] 모든 PC에서 `data` 폴더를 지운다 (로그인 토큰)
- [ ] 바꾼 설정을 되돌린다: 절전, 전원, 포트 범위(`start=49152 num=16384`), 업데이트 일시 중지
- [ ] (백엔드) 시험 팝업 `LT-*`를 목록에서 숨긴다. 예약이 있는 팝업은 백엔드 도구의 `retire`가 거절한다
- [ ] (백엔드) 대기열 한도와 JWT 수명을 되돌린다
