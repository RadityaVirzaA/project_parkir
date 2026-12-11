param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Start', 'Stop')]
    [string]$Action,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$local = Join-Path $root '.backups\local-ruang'
$runtime = Join-Path $local 'startup'
$tools = Join-Path $root '.backups\ruang-tooling'
$nodeHome = Join-Path $tools 'node\node-v24.22.3-win-x64'
$mysqlBin = Join-Path $tools 'mysql\mysql-8.4.13-winx64\bin'
$node = Join-Path $nodeHome 'node.exe'
$mysqlAdmin = Join-Path $mysqlBin 'mysqladmin.exe'
$mysqlConfig = Join-Path $local 'my.ini'
$privateFile = Join-Path $local 'mysql-admin.private'
$envFile = Join-Path $root '.env'
$backend = Join-Path $PSScriptRoot 'ruang-local-backend.js'
$frontend = Join-Path $root 'frontend'
$vite = Join-Path $frontend 'node_modules\vite\bin\vite.js'
$netstat = Join-Path $env:SystemRoot 'System32\netstat.exe'
$backendHealth = 'http://127.0.0.1:3000/api/health'
$frontendHealth = 'http://127.0.0.1:5173/api/health'
$loginUrl = 'http://127.0.0.1:5173/masuk'

function Get-PathPattern([string]$path) {
    '(?:"{0}"|{0})(?=\s|$)' -f [regex]::Escape($path)
}

$executablePattern = '^(?:"[^"]+"|\S+)\s+'
$backendCommandPrefix = $executablePattern + '--env-file=' + (Get-PathPattern $envFile) + '\s+'
$managedBackendPattern = $backendCommandPrefix + (Get-PathPattern $backend)
$backendPaths = @($backend, (Join-Path $local 'start-backend.mjs'), (Join-Path $root 'src\server.js'))
$backendEntryPattern = ($backendPaths | ForEach-Object { Get-PathPattern $_ }) -join '|'
# #launcher Tentukan alamat layanan MySQL, backend, dan frontend yang dijalankan lokal.
$services = @(
    @{
        Name = 'MySQL'; Port = 43306; Exe = (Join-Path $mysqlBin 'mysqld.exe'); Directory = $root
        Arguments = ('--defaults-file="{0}" --no-monitor' -f $mysqlConfig)
        CommandPattern = $executablePattern + '--defaults-file=' + (Get-PathPattern $mysqlConfig)
        Log = (Join-Path $local 'mysql.log'); Timeout = 90
    },
    @{
        Name = 'Backend'; Port = 3000; Exe = $node; Directory = $root
        Arguments = ('--env-file="{0}" "{1}"' -f $envFile, $backend)
        CommandPattern = $backendCommandPrefix + '(?:' + $backendEntryPattern + ')'
        Log = (Join-Path $runtime 'backend.err.log'); Timeout = 30
    },
    @{
        Name = 'Frontend'; Port = 5173; Exe = $node; Directory = $frontend
        Arguments = ('"{0}" "{1}" --host 127.0.0.1 --port 5173 --strictPort' -f $vite, $frontend)
        CommandPattern = $executablePattern + (Get-PathPattern $vite) + '\s+' + (Get-PathPattern $frontend)
        Log = (Join-Path $runtime 'frontend.err.log'); Timeout = 45
    }
)

function Get-ListenerIds($service) {
    $lines = & $netstat -ano
    if ($LASTEXITCODE -ne 0) { throw 'Gagal membaca pemilik port TCP Windows.' }
    $pattern = '^\s*TCP\s+\S+:' + $service.Port + '\s+(?:0\.0\.0\.0:0|\[::\]:0)\s+\S+\s+(\d+)\s*$'
    $lines | ForEach-Object { if ($_ -match $pattern) { [int]$Matches[1] } } | Sort-Object -Unique
}

function Get-ServiceRecord($service) {
    Join-Path $runtime ($service.Name + '.json')
}

function Get-MatchingProcess($service, [int]$processId) {
    $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
    try {
        if ($process -and $process.Path -eq $service.Exe) {
            # Keep a handle to this process so shutdown cannot target a reused PID.
            $null = $process.Handle
            if (-not $process.HasExited) { return $process }
        }
    } catch [System.ComponentModel.Win32Exception] {
        return
    } catch [System.InvalidOperationException] {
        return
    }
}

function Get-MatchingCommand($service, $process) {
    if (-not $process) { return }
    try {
        $command = (Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)" -ErrorAction Stop).CommandLine
    } catch {
        return
    }
    if ($command -match $service.CommandPattern) { return $command }
}

function Save-ServiceProcess($service, $process) {
    @{ Id = $process.Id; Created = $process.StartTime.ToFileTimeUtc().ToString() } |
        ConvertTo-Json -Compress | Set-Content -LiteralPath (Get-ServiceRecord $service) -Encoding ASCII
}

function Find-ServiceProcess($service, [int[]]$listeners) {
    $recordPath = Get-ServiceRecord $service
    if (Test-Path -LiteralPath $recordPath) {
        try {
            $record = Get-Content -LiteralPath $recordPath -Raw | ConvertFrom-Json
            $process = Get-MatchingProcess $service ([int]$record.Id)
            if ($process -and $process.StartTime.ToFileTimeUtc().ToString() -eq $record.Created -and
                (Get-MatchingCommand $service $process)) { return $process }
        } catch {
            Write-Warning "Catatan proses $($service.Name) tidak dapat diverifikasi."
        }
    }

    if ($listeners.Count -ne 1) { return }
    $process = Get-MatchingProcess $service $listeners[0]
    if (Get-MatchingCommand $service $process) { return $process }
}

function Assert-PortOwner($service, $process, [int[]]$listeners) {
    if ($listeners.Count -gt 0 -and ($listeners.Count -ne 1 -or -not $process -or $listeners[0] -ne $process.Id)) {
        throw "Port $($service.Port) untuk $($service.Name) dipakai proses yang tidak terverifikasi sebagai RUANG. (PID $($listeners -join ', '))."
    }
}

function Invoke-MySqlAdmin([string]$operation) {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $mysqlAdmin
    $info.Arguments = "--no-defaults --no-login-paths --protocol=TCP --host=127.0.0.1 --port=43306 --user=root --connect-timeout=3 --shutdown-timeout=30 $operation"
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.EnvironmentVariables.Remove('MYSQL_PWD')
    if ($operation -eq 'shutdown') {
        if (-not (Test-Path -LiteralPath $privateFile -PathType Leaf)) {
            throw "File kredensial lokal untuk shutdown MySQL tidak ditemukan di $privateFile."
        }
        $info.EnvironmentVariables['MYSQL_PWD'] = [IO.File]::ReadAllText($privateFile).TrimEnd("`r", "`n")
    }
    $client = [Diagnostics.Process]::Start($info)
    try {
        $null = $client.StandardOutput.ReadToEndAsync()
        $null = $client.StandardError.ReadToEndAsync()
        $timeout = if ($operation -eq 'shutdown') { 35000 } else { 5000 }
        if (-not $client.WaitForExit($timeout)) {
            $client.Kill()
            return $false
        }
        return $client.ExitCode -eq 0
    } finally {
        $client.Dispose()
    }
}

function Test-Health([string]$url) {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
    return $response.StatusCode -eq 200 -and ($response.Content | ConvertFrom-Json).data.status -eq 'ok'
}

function Wait-ServiceReady($service, $process, [scriptblock]$probe) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    while ($timer.Elapsed.TotalSeconds -lt $service.Timeout) {
        if ($process.HasExited) {
            throw "$($service.Name) berhenti saat startup (kode $($process.ExitCode)). Lihat $($service.Log)."
        }
        $listeners = @(Get-ListenerIds $service)
        Assert-PortOwner $service $process $listeners
        if ($listeners.Count -gt 0) {
            try { if (& $probe) { return } } catch { $probeError = $_.Exception.Message }
        }
        Start-Sleep -Milliseconds 500
    }
    $detail = if ($probeError) { " $probeError" }
    throw "$($service.Name) belum siap pada port $($service.Port) setelah $($service.Timeout) detik.$detail Lihat $($service.Log)."
}

function Start-ServiceProcess($service, [scriptblock]$probe) {
    $listeners = @(Get-ListenerIds $service)
    $process = Find-ServiceProcess $service $listeners
    Assert-PortOwner $service $process $listeners
    if ($process) {
        Write-Host "$($service.Name) sudah berjalan (PID $($process.Id))."
    } else {
        $options = @{
            FilePath = $service.Exe; ArgumentList = $service.Arguments; WorkingDirectory = $service.Directory
            WindowStyle = 'Hidden'; PassThru = $true
            RedirectStandardOutput = (Join-Path $runtime ($service.Name + '.out.log'))
            RedirectStandardError = (Join-Path $runtime ($service.Name + '.err.log'))
        }
        Write-Host "Menjalankan $($service.Name)..."
        $process = Start-Process @options
    }
    Save-ServiceProcess $service $process
    Wait-ServiceReady $service $process $probe
    Write-Host "$($service.Name) siap pada port $($service.Port) (PID $($process.Id))."
}

function Stop-ServiceProcess($service) {
    $listeners = @(Get-ListenerIds $service)
    $process = Find-ServiceProcess $service $listeners
    if (-not $process) {
        if ($listeners.Count -gt 0) {
            Write-Warning "Port $($service.Port) dipakai proses yang tidak terverifikasi sebagai RUANG. (PID $($listeners -join ', '))."
        } else {
            Write-Host "$($service.Name) sudah berhenti."
        }
        return
    }

    if ($service.Name -eq 'MySQL') {
        Wait-ServiceReady $service $process { $true }
        if (-not (Invoke-MySqlAdmin 'shutdown') -and -not $process.HasExited) {
            throw "Shutdown MySQL gagal. Periksa kredensial lokal dan log di $($service.Log)."
        }
    } elseif ($service.Name -eq 'Backend' -and
        (Get-MatchingCommand $service $process) -match $managedBackendPattern) {
        $request = Join-Path $runtime ("backend-stop-{0}.request" -f $process.Id)
        try {
            $null = New-Item -ItemType File -Path $request -Force
            if (-not $process.WaitForExit(30000)) {
                throw "Backend belum menutup koneksi (PID $($process.Id)). MySQL tetap berjalan."
            }
            if ($process.ExitCode -ne 0) { throw "Backend berhenti dengan kode $($process.ExitCode)." }
        } finally {
            if (Test-Path -LiteralPath $request) { Remove-Item -LiteralPath $request }
        }
    } else {
        if (-not $process.HasExited) { $process.Kill() }
    }
    if (-not $process.WaitForExit(30000)) { throw "$($service.Name) belum berhenti (PID $($process.Id))." }
    $recordPath = Get-ServiceRecord $service
    if (Test-Path -LiteralPath $recordPath) { Remove-Item -LiteralPath $recordPath }
    Write-Host "$($service.Name) berhenti (PID $($process.Id))."
}

$lock = $null
try {
    if (-not (Test-Path -LiteralPath $local -PathType Container)) { throw "Folder MySQL lokal tidak ditemukan di $local." }
    $null = New-Item -ItemType Directory -Path $runtime -Force
    try {
        $lock = [IO.File]::Open((Join-Path $runtime 'launcher.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [IO.IOException] {
        throw 'Launcher RUANG. sedang digunakan atau file kunci tidak dapat dibuka. Coba lagi setelah operasi selesai.'
    }

    if ($Action -eq 'Start') {
        foreach ($file in @($mysqlConfig, $mysqlAdmin, $envFile, $backend, $vite) + $services.Exe) {
            if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "File untuk startup tidak ditemukan di $file." }
        }
        if (-not (Test-Path -LiteralPath (Join-Path $local 'mysql-data\mysql.ibd') -PathType Leaf)) {
            throw "Database MySQL yang sudah ada tidak ditemukan di $local\mysql-data."
        }
        $env:Path = "$nodeHome;$env:Path"
        foreach ($service in $services) {
            $listeners = @(Get-ListenerIds $service)
            Assert-PortOwner $service (Find-ServiceProcess $service $listeners) $listeners
        }

        # Tunggu MySQL, lalu backend dan frontend. Pemeriksaan kesehatan memastikan layanan siap.
        Start-ServiceProcess $services[0] { Invoke-MySqlAdmin 'ping' }
        Start-ServiceProcess $services[1] { Test-Health $backendHealth }
        Start-ServiceProcess $services[2] {
            $page = Invoke-WebRequest -Uri $loginUrl -UseBasicParsing -TimeoutSec 3
            $page.StatusCode -eq 200 -and $page.Headers['Content-Type'] -like 'text/html*' -and (Test-Health $frontendHealth)
        }
        Write-Host "RUANG. siap di $loginUrl"
        if (-not $NoBrowser) { Start-Process -FilePath $loginUrl }
    } else {
        Stop-ServiceProcess $services[2]
        Stop-ServiceProcess $services[1]
        Stop-ServiceProcess $services[0]
    }
} catch {
    [Console]::Error.WriteLine("RUANG. ${Action} gagal. $($_.Exception.Message)")
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}
