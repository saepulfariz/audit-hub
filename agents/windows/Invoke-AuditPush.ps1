[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$HubUrl,

    [Parameter(Mandatory = $true)]
    [string]$Token,

    [string]$HostName = $env:COMPUTERNAME,

    [string]$ProjectsFile = ".\projects.json",

    [int]$TimeoutSec = 120
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ProjectsFile)) {
    throw "ProjectsFile not found: $ProjectsFile"
}

function Convert-ComposerVulns {
    param([object]$Json)

    $items = @()
    if ($null -eq $Json -or $null -eq $Json.advisories) {
        return $items
    }

    foreach ($pkgProp in $Json.advisories.PSObject.Properties) {
        $pkgName = $pkgProp.Name
        foreach ($adv in @($pkgProp.Value)) {

            $advId = Get-OptionalProp -Obj $adv -Name "advisoryId"
            $ghsa  = Get-OptionalProp -Obj $adv -Name "ghsa"
            $cve   = Get-OptionalProp -Obj $adv -Name "cve"
            $title = Get-OptionalProp -Obj $adv -Name "title"
            $sev   = Get-OptionalProp -Obj $adv -Name "severity"

            $items += [PSCustomObject]@{
                package_name = [string]$pkgName
                severity     = if ($sev) { ([string]$sev).ToLower() } else { "unknown" }
                advisory_id  = if ($advId) { [string]$advId } elseif ($ghsa) { [string]$ghsa } else { $null }
                cve          = if ($cve) { [string]$cve } else { $null }
                title        = if ($title) { [string]$title } else { "Composer advisory" }
            }


        }
    }

    return $items
}

function Get-OptionalProp {
    param(
        [object]$Obj,
        [string]$Name
    )
    if ($null -eq $Obj) { return $null }
    $prop = $Obj.PSObject.Properties[$Name]
    if ($null -eq $prop) { return $null }
    return $prop.Value
}

function Convert-NpmVulns {
    param([object]$Json)

    $items = @()
    if ($null -eq $Json -or $null -eq $Json.vulnerabilities) {
        return $items
    }

    foreach ($vulnProp in $Json.vulnerabilities.PSObject.Properties) {
        $pkgName = $vulnProp.Name
        $entry = $vulnProp.Value
        $viaList = @($entry.via)
        $firstAdvisory = $viaList | Where-Object { $_ -is [PSCustomObject] } | Select-Object -First 1

        $src   = Get-OptionalProp -Obj $firstAdvisory -Name "source"
        $cve   = Get-OptionalProp -Obj $firstAdvisory -Name "cve"
        $title = Get-OptionalProp -Obj $firstAdvisory -Name "title"
        $sev   = Get-OptionalProp -Obj $entry -Name "severity"

        $items += [PSCustomObject]@{
            package_name = [string]$pkgName
            severity     = if ($sev) { ([string]$sev).ToLower() } else { "unknown" }
            advisory_id  = if ($src) { [string]$src } else { $null }
            cve          = if ($cve) { (@($cve) -join ", ") } else { $null }
            title        = if ($title) { [string]$title } else { "npm vulnerability" }
        }
    }

    return $items
}

function Convert-PipVulns {
    param([object]$Json)

    $items = @()
    if ($null -eq $Json) {
        return $items
    }

    $deps = if ($Json.PSObject.Properties.Name -contains "dependencies") { $Json.dependencies } else { $Json }
    foreach ($dep in @($deps)) {
        foreach ($vuln in @($dep.vulns)) {
            $aliases = @($vuln.aliases)
            $cveId = ($aliases | Where-Object { $_ -like "CVE-*" } | Select-Object -First 1)
            $items += [PSCustomObject]@{
                package_name = [string]$dep.name
                severity     = "unknown"
                advisory_id  = if ($vuln.id) { [string]$vuln.id } else { $null }
                cve          = if ($cveId) { [string]$cveId } else { $null }
                title        = if ($vuln.description) { ([string]$vuln.description).Substring(0, [Math]::Min(200, ([string]$vuln.description).Length)) } else { "pip-audit advisory" }
            }
        }
    }

    return $items
}

function Resolve-ToolCommand {
    param(
        [string]$Name,
        [string[]]$FallbackPaths
    )

    $cmd = Get-Command -Name $Name -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Source) {
        return $cmd.Source
    }

    foreach ($p in $FallbackPaths) {
        if (-not [string]::IsNullOrWhiteSpace($p) -and (Test-Path -LiteralPath $p)) {
            return $p
        }
    }

    return $Name
}

function Invoke-EcosystemAudit {
    param(
        [string]$Ecosystem,
        [string]$ProjectPath
    )

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.WorkingDirectory = $ProjectPath
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true

    switch ($Ecosystem.ToLower()) {
        "composer" {
            $composerBin = Resolve-ToolCommand -Name "composer.bat" -FallbackPaths @(
                "C:\Users\<username>\.config\herd\bin\composer.bat",
                "C:\ProgramData\ComposerSetup\bin\composer.bat"
            )
            $psi.FileName = "cmd.exe"
            $psi.Arguments = "/d /c `"`"$composerBin`" audit --format=json --no-interaction`""
        }
        "npm" {
            $npmBin = Resolve-ToolCommand -Name "npm.cmd" -FallbackPaths @(
                "C:\Program Files\nodejs\npm.cmd"
            )
            $psi.FileName = "cmd.exe"
            $psi.Arguments = "/d /c `"`"$npmBin`" audit --json`""
        }
        "pip" {
            $pipAuditBin = Resolve-ToolCommand -Name "pip-audit.exe" -FallbackPaths @(
                "C:\Users\<username>\AppData\Local\Programs\Python\Python312\Scripts\pip-audit.exe"
            )
            $psi.FileName = "cmd.exe"
            $psi.Arguments = "/d /c `"`"$pipAuditBin`" -f json`""
        }
        default {
            throw "Unsupported ecosystem: $Ecosystem"
        }
    }

    # --- MULAI EDIT DI SINI ---
    $herdBin = "C:\Users\<username>\.config\herd\bin"
    $herdPhpDirs = @(Get-ChildItem -Path $herdBin -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    $extraPaths = @($herdBin) + $herdPhpDirs + @(
        "C:\Program Files\nodejs",
        "C:\ProgramData\ComposerSetup\bin"
    ) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) -and (Test-Path -LiteralPath $_) }

    if ($extraPaths.Count -gt 0) {
        $currentPath = if ($psi.EnvironmentVariables.ContainsKey("Path")) {
            $psi.EnvironmentVariables["Path"]
        } else {
            [Environment]::GetEnvironmentVariable("Path", "Machine")
        }
        $psi.EnvironmentVariables["Path"] = (($extraPaths -join ";") + ";" + $currentPath)
    }

    if (-not $psi.EnvironmentVariables.ContainsKey("COMPOSER_HOME")) {
        $psi.EnvironmentVariables["COMPOSER_HOME"] = "C:\Users\<username>\.config\herd\composer"
    }
    # --- SELESAI EDIT ---

    $proc = [System.Diagnostics.Process]::Start($psi)
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $proc.WaitForExit()

    return [PSCustomObject]@{
        ExitCode = $proc.ExitCode
        StdOut   = $stdout
        StdErr   = $stderr
    }
}


$projects = Get-Content -LiteralPath $ProjectsFile -Raw | ConvertFrom-Json
$headers = @{
    "Authorization" = "Bearer $Token"
    "Accept"        = "application/json"
}

foreach ($proj in @($projects)) {
    $eco = ([string]$proj.ecosystem).ToLower()
    $projPath = [string]$proj.path
    $projName = [string]$proj.name
    $scannedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

    $status = "clean"
    $exitCode = 0
    $vulns = @()

    try {
        if (-not (Test-Path -LiteralPath $projPath)) {
            throw "Project path missing: $projPath"
        }

        $res = Invoke-EcosystemAudit -Ecosystem $eco -ProjectPath $projPath
        $exitCode = [int]$res.ExitCode

        $parsed = $null
        if (-not [string]::IsNullOrWhiteSpace($res.StdOut)) {
            try {
                $parsed = $res.StdOut | ConvertFrom-Json
            } catch {
                $parsed = $null
            }
        }

        switch ($eco) {
            "composer" { $vulns = @(Convert-ComposerVulns -Json $parsed) }
            "npm"      { $vulns = @(Convert-NpmVulns -Json $parsed) }
            "pip"      { $vulns = @(Convert-PipVulns -Json $parsed) }
        }

        if ($vulns.Count -gt 0) {
            $status = "vulnerable"
        } elseif ($exitCode -ne 0 -and $null -eq $parsed) {
            $status = "failed"
        } else {
            $status = "clean"
        }
    } catch {
        $status = "failed"
        $exitCode = 1
        Write-Warning "[$HostName/$projName] Audit error: $($_.Exception.Message)"
    }

    $payload = @{
        host = @{
            name = $HostName
            os   = "windows"
        }
        project = @{
            name      = $projName
            path      = $projPath
            ecosystem = $eco
        }
        status          = $status
        scanned_at      = $scannedAt
        raw_exit_code   = $exitCode
        vulnerabilities = $vulns
    } | ConvertTo-Json -Depth 8

    try {
        Invoke-RestMethod `
            -Uri $HubUrl `
            -Method Post `
            -Headers $headers `
            -ContentType "application/json; charset=utf-8" `
            -Body $payload `
            -TimeoutSec $TimeoutSec | Out-Null

        Write-Host "[$HostName/$projName] Pushed status=$status findings=$($vulns.Count)"

        if ($status -eq "failed") {
            Write-Warning "[$HostName/$projName] exit=$exitCode stderr=$($res.StdErr.Trim())"
        }
    } catch {
        Write-Error "[$HostName/$projName] Failed to push report: $($_.Exception.Message)"
    }
}   