# 발생기 PC 한 대에서 돌린다. Windows 기본 PowerShell 5.1이면 된다 (Node, Git, 관리자 권한 필요 없음).
#
#   준비 검사:  powershell -ExecutionPolicy Bypass -File run-pc.ps1 -Run p4 -Pc 3 -Check
#   실행:       powershell -ExecutionPolicy Bypass -File run-pc.ps1 -Run p4 -Pc 3
#   중단:       이 창에서 Ctrl+C
#
# 이 파일은 UTF-8 BOM으로 저장한다. BOM이 없으면 PowerShell 5.1에서 한글이 깨져 실행되지 않는다.

param(
    [Parameter(Mandatory = $true)][string]$Run,
    [Parameter(Mandatory = $true)][int]$Pc,
    [string]$K6 = '',
    [switch]$Check
)

$ErrorActionPreference = 'Stop'
# param 기본값에서는 $PSScriptRoot가 비어 있어 여기서 정한다 (PowerShell 5.1)
if (-not $K6) { $K6 = Join-Path $PSScriptRoot 'bin\k6.exe' }
$K6Version = '2.4.0'
# 이 사양의 PC에서 HTTPS 5,000명을 재니 1명당 0.46MB였다 (2026-12-22). 두 배로 잡는다
$MbPerUser = 1
$SpareMb = 2048
$MinPorts = 30000
$MonitorSeconds = 5
$KillAfterSeconds = 90

$DataDir = Join-Path $PSScriptRoot "data\$Run\pc-$Pc"
$OutDir = Join-Path $PSScriptRoot "results\$Run\pc-$Pc"
$script:Blocked = $false

function Write-Result([string]$State, [string]$Name, [string]$Detail) {
    $color = @{ '좋음' = 'Green'; '주의' = 'Yellow'; '막힘' = 'Red' }[$State]
    Write-Host ("[{0}] {1}: {2}" -f $State, $Name, $Detail) -ForegroundColor $color
    if ($State -eq '막힘') { $script:Blocked = $true }
}

function Get-NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }

# 서버 시각(API-05)과 이 PC 시계의 차이. 다섯 번 재서 왕복이 가장 짧은 값을 쓴다
function Get-ServerOffset([string]$Target) {
    $best = $null
    foreach ($i in 1..5) {
        $watch = [Diagnostics.Stopwatch]::StartNew()
        $response = Invoke-WebRequest -Uri "$Target/api/server-time" -UseBasicParsing -TimeoutSec 10
        $roundTrip = $watch.ElapsedMilliseconds
        $receivedMs = Get-NowMs
        $serverTime = ($response.Content | ConvertFrom-Json).data.serverTime
        $serverMs = [DateTimeOffset]::Parse($serverTime, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeMilliseconds()
        if ($null -eq $best -or $roundTrip -lt $best.RoundTrip) {
            $best = [pscustomobject]@{
                RoundTrip = $roundTrip
                OffsetMs  = [long]($serverMs + $roundTrip / 2 - $receivedMs)
            }
        }
    }
    $best
}

function Test-Pc {
    # --- 막힘: 하나라도 있으면 실행하지 않는다 ---
    if (-not (Test-Path $K6)) {
        Write-Result '막힘' 'k6' "$K6 파일이 없다"
    } else {
        $version = (& $K6 version) -join ' '
        if ($version -match "v$([regex]::Escape($K6Version))\b") { Write-Result '좋음' 'k6' $K6Version }
        else { Write-Result '막힘' 'k6' "버전이 $K6Version 이 아니다 ($version)" }
    }

    if (-not (Test-Path "$DataDir\plan.json") -or -not (Test-Path "$DataDir\accounts.json")) {
        Write-Result '막힘' '데이터' "$DataDir 에 plan.json과 accounts.json이 없다"
        return $null
    }
    $plan = Get-Content "$DataDir\plan.json" -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($plan.pc.index -ne $Pc) { Write-Result '막힘' '데이터' "PC $($plan.pc.index)의 데이터다" }
    else { Write-Result '좋음' '데이터' "$($plan.pc.count)명, 팝업 $($plan.popupId)" }

    $offsetMs = 0
    try {
        $clock = Get-ServerOffset $plan.target
        $offsetMs = $clock.OffsetMs
        Write-Result '좋음' '서버 연결' ("{0}, 왕복 {1}ms, 이 PC 시계와 차이 {2:N1}초 (자동 보정)" -f $plan.target, $clock.RoundTrip, ($offsetMs / 1000))
    } catch {
        Write-Result '막힘' '서버 연결' "$($plan.target) 에서 서버 시각을 받지 못했다 ($($_.Exception.Message))"
    }

    $nowMs = (Get-NowMs) + $offsetMs
    $start = [DateTimeOffset]::FromUnixTimeMilliseconds($plan.startMs).ToOffset([TimeSpan]::FromHours(9))
    $leftSeconds = [math]::Floor(($plan.startMs - $nowMs) / 1000)
    if ($leftSeconds -lt 20) { Write-Result '막힘' '시작 시각' "$($start.ToString('HH:mm:ss')) 은 지났거나 너무 가깝다. 계획을 새로 만든다" }
    else { Write-Result '좋음' '시작 시각' "$($start.ToString('HH:mm:ss')) ($leftSeconds 초 남음)" }

    if ($plan.tokenExpiresMs -lt $plan.startMs + $plan.maxMs) { Write-Result '막힘' '로그인 토큰' '시험이 끝나기 전에 만료된다' }
    else { Write-Result '좋음' '로그인 토큰' '시험이 끝날 때까지 유효하다' }

    if (Test-Path "$OutDir\users.jsonl") { Write-Result '막힘' '결과 폴더' "$OutDir 에 이전 결과가 있다" }

    # --- 주의: 실행은 되지만 결과가 무효가 될 수 있다 ---
    $freeMb = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
    $needMb = $plan.pc.count * $MbPerUser + $SpareMb
    if ($freeMb -lt $needMb) { Write-Result '주의' '빈 메모리' "$freeMb MB. $needMb MB 이상을 권한다. 다른 프로그램을 끈다" }
    else { Write-Result '좋음' '빈 메모리' "$freeMb MB" }

    $adapters = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
    $wired = @($adapters | Where-Object PhysicalMediaType -eq '802.3')
    if ($wired.Count -eq 0) { Write-Result '주의' '네트워크' '유선 랜이 연결되지 않았다' }
    elseif ($adapters.Count -gt $wired.Count) { Write-Result '주의' '네트워크' 'Wi-Fi가 켜져 있다. 끈다' }
    else { Write-Result '좋음' '네트워크' "유선 $($wired[0].LinkSpeed)" }

    # 화면 언어와 상관없이 마지막 숫자가 포트 수다
    $ports = [int]@([regex]::Matches(((netsh int ipv4 show dynamicport tcp) -join ' '), '\d+') | ForEach-Object Value)[-1]
    if ($ports -lt $MinPorts) { Write-Result '주의' '포트 범위' "$ports 개. 장애로 재연결이 몰리면 모자랄 수 있다 (README의 포트 넓히기)" }
    else { Write-Result '좋음' '포트 범위' "$ports 개" }

    # 마지막 두 값이 전원 연결, 배터리일 때의 절전 시간(초)이다. 0이면 끔
    $sleepValues = [regex]::Matches(((powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE) -join ' '), '0x[0-9a-fA-F]{8}')
    if ($sleepValues.Count -ge 2 -and [Convert]::ToInt32($sleepValues[$sleepValues.Count - 2].Value, 16) -ne 0) {
        Write-Result '주의' '절전' '켜져 있다. 끈다'
    } else { Write-Result '좋음' '절전' '꺼져 있다' }

    [pscustomobject]@{ Plan = $plan; OffsetMs = $offsetMs }
}

function Add-MonitorRow([Diagnostics.Process]$Process, [long]$OffsetMs) {
    $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
    $os = Get-CimInstance Win32_OperatingSystem
    $memory = [math]::Round(100 * (1 - $os.FreePhysicalMemory / $os.TotalVisibleMemorySize))
    $Process.Refresh()
    $k6Mb = if ($Process.HasExited) { 0 } else { [math]::Round($Process.WorkingSet64 / 1MB) }
    Add-Content -Path "$OutDir\monitor.csv" -Encoding ascii -Value ("{0},{1},{2},{3}" -f ((Get-NowMs) + $OffsetMs), $cpu, $memory, $k6Mb)
    [pscustomobject]@{ Cpu = $cpu; Memory = $memory; K6Mb = $k6Mb }
}

$ready = Test-Pc
if ($script:Blocked) {
    Write-Host '막힘을 해결한 뒤 다시 실행한다.' -ForegroundColor Red
    exit 1
}
if ($Check) {
    Write-Host '실행할 수 있다.' -ForegroundColor Green
    exit 0
}

$plan = $ready.Plan
New-Item -ItemType Directory -Force $OutDir | Out-Null
Set-Content -Path "$OutDir\monitor.csv" -Encoding ascii -Value 'at_ms,cpu_percent,memory_percent,k6_mb'

$env:LT_DATA = $DataDir -replace '\\', '/'
$env:LT_OUT = $OutDir -replace '\\', '/'
$env:LT_OFFSET_MS = "$($ready.OffsetMs)"

$arguments = @(
    'run', '--quiet', '--no-usage-report', '--log-format', 'raw',
    # 요청 실패 경고는 수천 줄이라 남기지 않는다. 실패 수는 summary.json에 있다
    '--log-output', "`"file=$OutDir\k6.log,level=error`"",
    '--console-output', "`"$OutDir\users.jsonl`"",
    "`"$PSScriptRoot\scenarios\journey.js`""
)
Write-Host "k6를 시작한다. 가상 사용자를 준비한 뒤 시작 시각까지 기다린다. 중단은 Ctrl+C."
$process = Start-Process -FilePath $K6 -ArgumentList $arguments -NoNewWindow -PassThru
$null = $process.Handle # 이 줄이 없으면 PowerShell 5.1에서 ExitCode가 비어 있다

$endMs = $plan.startMs + $plan.maxMs
try {
    while (-not $process.HasExited) {
        $row = Add-MonitorRow $process $ready.OffsetMs
        $left = [math]::Round(($plan.startMs - (Get-NowMs) - $ready.OffsetMs) / 1000)
        $when = if ($left -gt 0) { "시작까지 $left 초" } else { "시작 뒤 $(-$left)초" }
        Write-Host ("{0} | CPU {1}% | 메모리 {2}% | k6 {3:N0}MB" -f $when, $row.Cpu, $row.Memory, $row.K6Mb)
        if ((Get-NowMs) + $ready.OffsetMs -gt $endMs + $KillAfterSeconds * 1000) {
            Write-Host '끝날 시각이 지나도 k6가 살아 있어 강제로 끝낸다.' -ForegroundColor Red
            $process.Kill()
        }
        $null = $process.WaitForExit($MonitorSeconds * 1000)
    }
} finally {
    # Ctrl+C는 k6에도 전달된다. k6가 결과를 쓰고 끝날 때까지 기다린다
    if (-not $process.HasExited -and -not $process.WaitForExit(40000)) { $process.Kill() }
}

Write-Host "k6 종료 코드 $($process.ExitCode) (0 정상, 99 자동 중단, 105 Ctrl+C)"
if (Test-Path "$OutDir\k6.log") { Get-Content "$OutDir\k6.log" -Encoding UTF8 -Tail 5 | Write-Host }
Write-Host "이 폴더를 조정 PC의 같은 위치로 복사한다: $OutDir"
exit $process.ExitCode
