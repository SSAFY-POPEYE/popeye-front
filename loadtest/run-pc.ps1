# 발생기 PC에서 돈다. 2-start-pc.cmd를 더블클릭하면 실행된다.
# Windows 기본 PowerShell 5.1이면 된다. 설치도 관리자 권한도 필요 없다.
#
# 번호, 단계, 시작 시각을 묻고 자기 몫만 이 PC로 복사한 뒤 단계를 차례로 실행한다.
# 다른 PC와 통신하지 않는다. 서버 시각에 맞춰 같은 순간에 시작한다.
# 끝나면 결과를 압축 파일 하나로 만들고, 이 PC에 받은 시험 파일과 토큰을 지운다.
#
# 이 파일은 UTF-8 BOM으로 저장한다. BOM이 없으면 PowerShell 5.1에서 한글이 깨져 실행되지 않는다.

$ErrorActionPreference = 'Stop'
$K6Version = '2.4.0'
# 이 사양의 PC에서 HTTPS 5,000명을 재니 1명당 0.48MB였다 (2026-12-22). 두 배로 잡는다
$MbPerUser = 1
$SpareMb = 2048
$MonitorSeconds = 5
$KillAfterSeconds = 90
# 가상 사용자를 준비할 시간. 단계가 시작하기 이만큼 전에 k6를 켠다
$WarmUpMs = 60000
# 첫 줄 서기 기준. merge.mjs와 같다
$FirstP99LimitMs = 1000
$CpuLimit = 80
$MemoryLimit = 90
$MaxAsk = 50

$Source = $PSScriptRoot
# 보낸 파일의 목록 (plan.mjs). 받은 폴더에만 있다. 없으면 서산 PC의 원본 폴더이니 지우지 않는다
$ListPath = "$Source\files.txt"
$script:Blocked = $false

# 예상하지 못한 오류. 영어로 된 긴 내용 대신 한 줄로 알리고 멈춘다
trap {
    Write-Host "`n오류로 멈췄다: $($_.Exception.Message) (줄 $($_.InvocationInfo.ScriptLineNumber))" -ForegroundColor Red
    exit 1
}

# --- 화면과 입력 ---

function Write-Result([string]$State, [string]$Name, [string]$Detail) {
    $color = @{ '좋음' = 'Green'; '주의' = 'Yellow'; '막힘' = 'Red' }[$State]
    Write-Host ("[{0}] {1}: {2}" -f $State, $Name, $Detail) -ForegroundColor $color
    if ($State -eq '막힘') { $script:Blocked = $true }
}

# 같은 줄에 덮어쓴다
function Write-Status([string]$Text) { Write-Host -NoNewline ("`r" + $Text.PadRight(70)) }

# 맞는 답을 적을 때까지 묻는다. $Convert는 답을 값으로 바꾸고, 틀리면 이유를 던진다
function Read-Answer([string]$Question, [scriptblock]$Convert) {
    foreach ($i in 1..$MaxAsk) {
        $answer = "$(Read-Host $Question)".Trim()
        try { return & $Convert $answer }
        catch { Write-Host "  $($_.Exception.Message)" -ForegroundColor Yellow }
    }
    throw '입력을 확인하지 못했다. 창을 닫고 다시 실행한다.'
}

function Read-Integer([string]$Question, [int]$Min, [int]$Max, $Default) {
    Read-Answer $Question {
        param($answer)
        if ($answer -eq '' -and $null -ne $Default) { return $Default }
        if ($answer -notmatch '^\d{1,3}$' -or [int]$answer -lt $Min -or [int]$answer -gt $Max) { throw "$Min~$Max 사이의 숫자를 적는다" }
        [int]$answer
    }
}

function Format-Clock([long]$Ms) {
    [DateTimeOffset]::FromUnixTimeMilliseconds($Ms).ToOffset([TimeSpan]::FromHours(9)).ToString('HH:mm:ss')
}

# 창을 클릭해도 멈추지 않게 하고(빠른 편집 끄기), 도는 동안 절전을 막는다. 창을 닫으면 원래대로다
function Initialize-Window {
    Add-Type -Namespace LoadTest -Name Native -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern System.IntPtr GetStdHandle(int id);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(System.IntPtr handle, out uint mode);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(System.IntPtr handle, uint mode);
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
'@
    $handle = [LoadTest.Native]::GetStdHandle(-10)
    $mode = [uint32]0
    if ([LoadTest.Native]::GetConsoleMode($handle, [ref]$mode)) {
        $null = [LoadTest.Native]::SetConsoleMode($handle, ($mode -band (-bnot [uint32]0x40)) -bor [uint32]0x80)
    }
    $null = [LoadTest.Native]::SetThreadExecutionState([uint32]2147483649)
}

# --- 시각 ---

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
            $best = [pscustomobject]@{ RoundTrip = $roundTrip; OffsetMs = [long]($serverMs + $roundTrip / 2 - $receivedMs) }
        }
    }
    $best
}

function Read-StartMs([long]$OffsetMs, [long]$OpenMs) {
    Read-Answer '첫 시작 시각 (예: 15:30, 모든 PC에 똑같이)' {
        param($answer)
        if ($answer -notmatch '^([01]?\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$') { throw '15:30 처럼 24시간제로 적는다' }
        $clock = New-Object TimeSpan ([int]$Matches[1]), ([int]$Matches[2]), ([int]"0$($Matches[4])")
        $nowMs = (Get-NowMs) + $OffsetMs
        $today = [DateTimeOffset]::FromUnixTimeMilliseconds($nowMs).ToOffset([TimeSpan]::FromHours(9))
        $startMs = (New-Object DateTimeOffset $today.Date, ([TimeSpan]::FromHours(9))).Add($clock).ToUnixTimeMilliseconds()
        if ($startMs -lt $nowMs + $WarmUpMs) { throw "지금은 $(Format-Clock $nowMs)이다. 1분 넘게 남은 시각을 적는다" }
        if ($startMs -lt $OpenMs) { throw "시험 팝업이 $(Format-Clock $OpenMs)에 열린다. 그 뒤로 적는다" }
        $startMs
    }
}

function Wait-Until([long]$TargetMs, [long]$OffsetMs, [string]$Text) {
    while ($true) {
        $left = $TargetMs - (Get-NowMs) - $OffsetMs
        if ($left -le 0) { break }
        $seconds = [math]::Ceiling($left / 1000)
        Write-Status ("{0} ({1}분 {2}초 뒤)" -f $Text, [math]::Floor($seconds / 60), ($seconds % 60))
        Start-Sleep -Milliseconds ([math]::Min($left, 1000))
    }
    Write-Status ''
}

# --- 준비 ---

# 받은 폴더에서 이 PC의 몫만 복사한다. 다른 PC의 토큰은 가져오지 않는다. 이전 결과는 남긴다
function Copy-MyShare([int]$Pc) {
    New-Item -ItemType Directory -Force "$Local\data", "$Local\bin" | Out-Null
    Copy-Item "$Source\bin\k6.exe" "$Local\bin\k6.exe" -Force
    Copy-Item "$Source\scenarios", "$Source\lib" $Local -Recurse -Force
    Copy-Item "$Source\data\plan.json" "$Local\data\plan.json" -Force
    Copy-Item "$Source\data\accounts\pc-$Pc.json" "$Local\data\accounts.json" -Force
}

function Get-MyCount($Stage, [int]$PcCount, [int]$Pc) { [int][math]::Ceiling(($Stage.users - $Pc + 1) / $PcCount) }

# 막힘이 하나라도 있으면 실행하지 않는다. 주의는 실행되지만 결과가 무효가 될 수 있다
function Test-Pc($Plan, [int]$Pc) {
    $script:Blocked = $false
    $version = (& "$Local\bin\k6.exe" version) -join ' '
    if ($version -match "v$([regex]::Escape($K6Version))\b") { Write-Result '좋음' 'k6' $K6Version }
    else { Write-Result '막힘' 'k6' "버전이 $K6Version 이 아니다 ($version)" }

    $offsetMs = 0
    try {
        $clock = Get-ServerOffset $Plan.target
        $offsetMs = $clock.OffsetMs
        Write-Result '좋음' '서버 연결' ("왕복 {0}ms, 이 PC 시계와 차이 {1:N1}초 (자동 보정)" -f $clock.RoundTrip, ($offsetMs / 1000))
    } catch {
        Write-Result '막힘' '서버 연결' "$($Plan.target)에서 서버 시각을 받지 못했다 ($($_.Exception.Message))"
    }

    $largest = ($Plan.stages | ForEach-Object { Get-MyCount $_ $Plan.pcCount $Pc } | Measure-Object -Maximum).Maximum
    $freeMb = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
    $needMb = $largest * $MbPerUser + $SpareMb
    if ($freeMb -lt $needMb) { Write-Result '주의' '빈 메모리' "$freeMb MB. $needMb MB 이상이 필요하다. 다른 프로그램을 끈다" }
    else { Write-Result '좋음' '빈 메모리' "$freeMb MB" }

    $adapters = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
    $wired = @($adapters | Where-Object PhysicalMediaType -eq '802.3')
    if ($wired.Count -eq 0) { Write-Result '주의' '네트워크' '유선 랜이 연결되지 않았다' }
    elseif ($adapters.Count -gt $wired.Count) { Write-Result '주의' '네트워크' 'Wi-Fi가 켜져 있다. 끈다' }
    else { Write-Result '좋음' '네트워크' "유선 $($wired[0].LinkSpeed)" }
    $offsetMs
}

# --- 실행 ---

function Get-OutDir($Plan, [int]$Stage, [int]$Attempt, [int]$Pc) { "$Local\results\$($Plan.id)\$Stage-$Attempt\pc-$Pc" }

function Add-MonitorRow([Diagnostics.Process]$Process, [long]$OffsetMs, [string]$OutDir) {
    $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
    $os = Get-CimInstance Win32_OperatingSystem
    $memory = [math]::Round(100 * (1 - $os.FreePhysicalMemory / $os.TotalVisibleMemorySize))
    $Process.Refresh()
    $k6Mb = if ($Process.HasExited) { 0 } else { [math]::Round($Process.WorkingSet64 / 1MB) }
    Add-Content -Path "$OutDir\monitor.csv" -Encoding ascii -Value ("{0},{1},{2},{3}" -f ((Get-NowMs) + $OffsetMs), $cpu, $memory, $k6Mb)
    [pscustomobject]@{ AtMs = (Get-NowMs) + $OffsetMs; Cpu = $cpu; Memory = $memory }
}

# 이 PC의 결과만 본다. 모든 PC를 합친 판정은 merge.mjs가 한다
function Get-MyVerdict([string]$OutDir, [int]$Count, [int]$MaxCpu, [int]$MaxMemory) {
    $okCount = 0
    $reserved = 0
    $times = New-Object 'System.Collections.Generic.List[int]'
    if (Test-Path "$OutDir\users.jsonl") {
        foreach ($line in [IO.File]::ReadLines("$OutDir\users.jsonl")) {
            if ($line -match '^\{"t":.*"status":(\d+),.*"ms":(\d+)') {
                if ($Matches[1] -eq '201') { $okCount += 1 }
                $times.Add([int]$Matches[2])
            } elseif ($line.Contains('"end":"RESERVED"')) { $reserved += 1 }
        }
    }
    $times.Sort()
    $p99 = if ($times.Count) { $times[[math]::Max(0, [math]::Ceiling($times.Count * 0.99) - 1)] } else { 0 }
    $reasons = @()
    if ($okCount -lt $Count) { $reasons += "줄 서기 $($Count - $okCount)건이 한 번에 되지 않았다" }
    if ($reserved -lt $Count) { $reasons += "예약하지 못한 사람 $($Count - $reserved)명" }
    if ($p99 -ge $FirstP99LimitMs) { $reasons += "줄 서기가 느리다 (p99 $FirstP99LimitMs ms 이상)" }
    # 서버가 아니라 이 PC의 문제다. 멈추지는 않지만 합친 판정에서 이 단계가 무효가 된다
    $warnings = @()
    if ($MaxCpu -ge $CpuLimit) { $warnings += "이 PC의 CPU가 $CpuLimit%를 넘어 이 단계는 무효다. 다른 프로그램을 끈다" }
    if ($MaxMemory -ge $MemoryLimit) { $warnings += "이 PC의 메모리가 $MemoryLimit%를 넘어 이 단계는 무효다. 다른 프로그램을 끈다" }
    [pscustomobject]@{
        Reasons = $reasons
        Warnings = $warnings
        Summary = "줄 서기 {0:N0}/{2:N0}, 예약 {1:N0}/{2:N0}, p99 {3:N0}ms, CPU 최대 {4}%" -f $okCount, $reserved, $Count, $p99, $MaxCpu
    }
}

# 한 단계를 실행한다. 통과하면 $true
function Invoke-Stage($Plan, [int]$Pc, [int]$Stage, [int]$Attempt, [long]$StartMs, [long]$OffsetMs) {
    $stagePlan = $Plan.stages[$Stage]
    $outDir = Get-OutDir $Plan $Stage $Attempt $Pc
    # 단계마다 시계를 다시 맞춘다. 서버가 답하지 않으면 앞에서 잰 값으로 그대로 시작한다
    try { $OffsetMs = (Get-ServerOffset $Plan.target).OffsetMs } catch { }
    New-Item -ItemType Directory -Force $outDir | Out-Null
    Set-Content -Path "$outDir\monitor.csv" -Encoding ascii -Value 'at_ms,cpu_percent,memory_percent,k6_mb'

    $env:LT_DATA = "$Local\data" -replace '\\', '/'
    $env:LT_OUT = $outDir -replace '\\', '/'
    $env:LT_OFFSET_MS = "$offsetMs"
    $env:LT_START_MS = "$StartMs"
    $env:LT_STAGE = "$Stage"
    $env:LT_ATTEMPT = "$Attempt"
    $env:LT_PC = "$Pc"
    $arguments = @(
        'run', '--quiet', '--no-usage-report', '--log-format', 'raw',
        # 요청 실패 경고는 수천 줄이라 남기지 않는다. 실패 수는 summary.json에 있다
        '--log-output', "`"file=$outDir\k6.log,level=error`"",
        '--console-output', "`"$outDir\users.jsonl`"",
        "`"$Local\scenarios\journey.js`""
    )
    $process = Start-Process -FilePath "$Local\bin\k6.exe" -ArgumentList $arguments -NoNewWindow -PassThru
    $null = $process.Handle # 이 줄이 없으면 PowerShell 5.1에서 ExitCode가 비어 있다

    $killMs = $StartMs + $stagePlan.maxMs + $KillAfterSeconds * 1000
    $maxCpu = 0
    $maxMemory = 0
    try {
        while (-not $process.HasExited) {
            $row = Add-MonitorRow $process $offsetMs $outDir
            $left = [math]::Round(($StartMs - $row.AtMs) / 1000)
            $when = if ($left -gt 0) { "시작까지 $left 초" } else { "시작 뒤 $(-$left)초" }
            Write-Status ("{0}단계 {1} | CPU {2}% | 메모리 {3}%" -f $Stage, $when, $row.Cpu, $row.Memory)
            if ($left -le 0) {
                $maxCpu = [math]::Max($maxCpu, $row.Cpu)
                $maxMemory = [math]::Max($maxMemory, $row.Memory)
            }
            if ($row.AtMs -gt $killMs) { $process.Kill() }
            $null = $process.WaitForExit($MonitorSeconds * 1000)
        }
    } finally {
        # Ctrl+C는 k6에도 전달된다. k6가 결과를 쓰고 끝날 때까지 기다린다
        if (-not $process.HasExited -and -not $process.WaitForExit(40000)) { $process.Kill() }
        @{
            id = $Plan.id; stage = $Stage; attempt = $Attempt; pc = $Pc
            startMs = $StartMs; offsetMs = $offsetMs; exitCode = $process.ExitCode
        } | ConvertTo-Json -Compress | Set-Content "$outDir\run.json" -Encoding ascii
    }
    Write-Status ''

    $verdict = Get-MyVerdict $outDir (Get-MyCount $stagePlan $Plan.pcCount $Pc) $maxCpu $maxMemory
    if ($verdict.Reasons.Count -eq 0) {
        $color = if ($verdict.Warnings.Count) { 'Yellow' } else { 'Green' }
        $word = if ($verdict.Warnings.Count) { '무효' } else { '통과' }
        Write-Host ("`r{0}  {1}단계 {2}  {3}" -f (Format-Clock $StartMs), $Stage, $word, $verdict.Summary) -ForegroundColor $color
        $verdict.Warnings | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
        return $true
    }
    Write-Host ("`r{0}  {1}단계 실패  {2}" -f (Format-Clock $StartMs), $Stage, $verdict.Summary) -ForegroundColor White -BackgroundColor DarkRed
    $verdict.Reasons + $verdict.Warnings | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    if ($process.ExitCode -eq 99) { Write-Host '  - 요청의 90% 이상이 실패해 자동으로 멈췄다' -ForegroundColor Red }
    elseif (Test-Path "$outDir\k6.log") { Get-Content "$outDir\k6.log" -Encoding UTF8 -Tail 3 | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red } }
    $false
}

# 단계, 시도, 시각을 묻고 끝까지 돌린다. 실패하면 다음 단계로 가지 않는다
function Start-Stages($Plan, [int]$Pc, [long]$OffsetMs) {
    $last = $Plan.stages.Count - 1
    $first = Read-Integer "어느 단계부터 (0~$last, 처음이면 그냥 Enter)" 0 $last 0
    $attempts = $Plan.stages[0].popupIds.Count
    $attempt = Read-Integer "몇 번째 시도 (1~$attempts, 처음이면 그냥 Enter)" 1 $attempts 1
    $used = @($first..$last | Where-Object { Test-Path (Get-OutDir $Plan $_ $attempt $Pc) })
    if ($used.Count) {
        Write-Host "$attempt 번째 시도의 $($used -join ', ')단계는 이미 했다. 다른 시도 번호를 적는다. 다 썼으면 1-prepare.cmd부터 다시 한다." -ForegroundColor Yellow
        return
    }
    $startMs = Read-StartMs $OffsetMs $Plan.openMs

    $schedule = @()
    $atMs = $startMs
    foreach ($stage in $first..$last) {
        $schedule += [pscustomobject]@{ Stage = $stage; StartMs = $atMs }
        $atMs += $Plan.stages[$stage].gapMs
    }
    if ($Plan.tokenExpiresMs -lt $atMs) {
        Write-Host "로그인 토큰이 $(Format-Clock $Plan.tokenExpiresMs)에 만료돼 끝까지 할 수 없다. 더 일찍 시작하거나 다시 준비한다." -ForegroundColor Red
        return
    }
    Write-Host ''
    $schedule | ForEach-Object { Write-Host ("  {0}  {1}단계 {2,7:N0}명" -f (Format-Clock $_.StartMs), $_.Stage, $Plan.stages[$_.Stage].users) }
    Write-Host "`n이제 손대지 않아도 된다. 급히 멈추려면 이 창을 닫는다.`n"

    foreach ($item in $schedule) {
        Wait-Until ($item.StartMs - $WarmUpMs) $OffsetMs "$(Format-Clock $item.StartMs)에 $($item.Stage)단계를 시작한다"
        if (-not (Invoke-Stage $Plan $Pc $item.Stage $attempt $item.StartMs $OffsetMs)) {
            Write-Host "`n다음 단계로 가지 않는다. 다른 PC의 창도 확인하고 멈춘다." -ForegroundColor Red
            return
        }
    }
    Write-Host "`n모든 단계를 마쳤다." -ForegroundColor Green
}

# --- 마무리 ---

# 결과를 다운로드 폴더에 압축 파일 하나로 만든다. 다 담긴 것을 확인하고 경로를 돌려준다. 결과가 없으면 $null
function New-ResultZip($Plan, [int]$Pc) {
    $root = "$Local\results"
    if (-not (Test-Path "$root\$($Plan.id)")) { return $null }
    $files = @(Get-ChildItem "$root\$($Plan.id)" -Recurse -File | ForEach-Object {
        [pscustomobject]@{ Path = $_.FullName; Length = $_.Length; Name = $_.FullName.Substring($root.Length + 1) -replace '\\', '/' }
    })
    if ($files.Count -eq 0) { return $null }

    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    $folder = "$env:USERPROFILE\Downloads"
    if (-not (Test-Path $folder)) { $folder = $env:USERPROFILE }
    $zipPath = "$folder\result-$($Plan.id)-pc-$Pc.zip"
    if (Test-Path $zipPath) { Remove-Item $zipPath }
    $zip = [IO.Compression.ZipFile]::Open($zipPath, 'Create')
    try { foreach ($file in $files) { $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.Path, $file.Name) } }
    finally { $zip.Dispose() }

    $zip = [IO.Compression.ZipFile]::OpenRead($zipPath)
    try { $missing = @($files | Where-Object { $entry = $zip.GetEntry($_.Name); -not $entry -or $entry.Length -ne $_.Length }) }
    finally { $zip.Dispose() }
    if ($missing.Count) { throw "결과 파일 $($missing.Count)개가 압축 파일에 담기지 않았다. 아무것도 지우지 않았다" }
    $zipPath
}

function Remove-EmptyFolder([string]$Path) {
    if ((Test-Path -LiteralPath $Path) -and -not (Get-ChildItem -LiteralPath $Path -Force)) { Remove-Item -LiteralPath $Path }
}

# 받은 폴더에서 목록에 적힌 파일만 지운다. 압축을 다운로드 폴더에 바로 풀었어도 다른 파일은 그대로 둔다
function Remove-ReceivedFiles($Plan) {
    $files = @(Get-Content -LiteralPath $ListPath | Where-Object { $_ -and $_ -notmatch '\.\.|:' })
    $folders = @{}
    foreach ($file in $files) {
        Remove-Item -LiteralPath "$Source\$file" -Force -ErrorAction SilentlyContinue
        $parent = Split-Path $file
        while ($parent) { $folders[$parent] = $true; $parent = Split-Path $parent }
    }
    $left = @($files | Where-Object { Test-Path -LiteralPath "$Source\$_" })
    if ($left.Count) { return $left | ForEach-Object { "$Source\$_" } }
    Remove-Item -LiteralPath $ListPath
    $folders.Keys | Sort-Object Length -Descending | ForEach-Object { Remove-EmptyFolder "$Source\$_" }

    # 받은 압축 파일. 이름에 이 준비의 id가 있는 것만 지운다. 두 번 받으면 (1)이 붙는다
    $outer = Split-Path $Source
    $places = @($Source, $outer, (Split-Path $outer), "$env:USERPROFILE\Downloads") | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
    $zips = @($places | ForEach-Object { Get-ChildItem -LiteralPath $_ -File -Filter "loadtest-$($Plan.id)*.zip" } | Where-Object Name -match "^loadtest-$($Plan.id)( ?\(\d+\))?\.zip$")
    $zips | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue }
    Remove-EmptyFolder $Source
    if ((Split-Path $outer -Leaf) -like "loadtest-$($Plan.id)*") { Remove-EmptyFolder $outer }
    $zips | Where-Object { Test-Path -LiteralPath $_.FullName } | ForEach-Object { $_.FullName }
}

# 결과 파일을 만들고, 보냈다고 답하면 이 PC의 시험 파일과 토큰을 지운다. 끝나면 $true
function Complete-Pc($Plan, [int]$Pc) {
    $isReceived = Test-Path -LiteralPath $ListPath
    $zipPath = New-ResultZip $Plan $Pc
    if ($zipPath) { Write-Host "`n결과 파일: $zipPath" -ForegroundColor Green }
    else { Write-Host "`n아직 결과가 없다." -ForegroundColor Yellow }

    if ($isReceived) {
        if ($zipPath) {
            & explorer.exe "/select,$zipPath"
            Write-Host '열린 폴더에서 이 파일을 Mattermost로 보낸다. 토큰은 들어 있지 않다.'
        }
        $question = if ($zipPath) { '보냈으면 1 (시험 파일과 토큰을 지운다), 메뉴로 돌아가려면 2' } else { '지우고 끝내려면 1, 메뉴로 돌아가려면 2' }
        if ((Read-Integer $question 1 2 $null) -eq 2) { return $false }
    }

    Remove-Item $Local -Recurse -Force
    Remove-EmptyFolder (Split-Path $Local)
    if (-not $isReceived) {
        Write-Host "이 PC에서 3-result.cmd를 실행하면 결과 파일을 찾아 판정한다.`n$Source\data에는 로그인 토큰이 남아 있다. 시험이 모두 끝나면 지운다."
        return $true
    }
    $left = @(Remove-ReceivedFiles $Plan)
    if ($left.Count) {
        Write-Host "지우지 못한 파일이 있다. 로그인 토큰이 들어 있을 수 있으니 직접 지운다.`n  $($left -join "`n  ")" -ForegroundColor Red
    } else {
        Write-Host '이 PC의 시험 파일과 토큰을 지웠다. Mattermost에서 로그아웃하고 창을 닫는다.' -ForegroundColor Green
    }
    $true
}

# --- 시작 ---

Initialize-Window
if (-not (Test-Path "$Source\data\plan.json")) {
    Write-Host '준비가 안 된 폴더다. 받은 압축 파일을 풀었는지 확인한다. 서산 PC라면 1-prepare.cmd를 먼저 돌린다.' -ForegroundColor Red
    exit 1
}
$plan = Get-Content "$Source\data\plan.json" -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Host "부하 테스트 $($plan.id)  대상 $($plan.target)`n"

$pc = Read-Integer "PC 번호 (1~$($plan.pcCount))" 1 $plan.pcCount $null
$Host.UI.RawUI.WindowTitle = "부하 테스트 $pc 번 PC"
$Local = "$env:USERPROFILE\popeye-loadtest\pc-$pc"
Copy-MyShare $pc
Write-Host ''

$offsetMs = Test-Pc $plan $pc
Write-Host ''
if ($script:Blocked) { Write-Host '막힘을 해결한 뒤 다시 실행한다.' -ForegroundColor Red }
else { Start-Stages $plan $pc $offsetMs }

while ($true) {
    Write-Host "`n  1  다시 하기 (단계와 새 시각을 적는다)`n  2  결과 파일을 만들고 끝내기"
    $choice = Read-Integer '번호' 1 2 $null
    if ($choice -eq 2) {
        if (Complete-Pc $plan $pc) { exit 0 }
        continue
    }
    $offsetMs = Test-Pc $plan $pc
    Write-Host ''
    if (-not $script:Blocked) { Start-Stages $plan $pc $offsetMs }
}
