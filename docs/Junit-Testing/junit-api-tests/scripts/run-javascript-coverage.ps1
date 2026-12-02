param(
    [ValidateSet("frontend", "extension")]
    [string]$Project = "frontend"
)

$ErrorActionPreference = "Stop"
$JunitDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RepoRoot = (Resolve-Path (Join-Path $JunitDir "..")).Path

if ($Project -eq "frontend") {
    $ProjectDir = Join-Path $RepoRoot "functional-ui-models-backend\frontend"
    $ReportName = "frontend-js"
    # The existing Node tests import .ts modules directly. Node 22.18+ enables
    # native type stripping by default; TSX React components need a browser runner.
    $CoverageArgs = @(
        "--all", "--src=src",
        "--extension=.js", "--extension=.mjs", "--extension=.ts",
        "--reporter=text", "--reporter=html", "--reporter=lcov",
        "--report-dir=../../junit-api-tests/reports/coverage/$ReportName"
    )
} else {
    $ProjectDir = Join-Path $RepoRoot "Browser_Extension\backend"
    $ReportName = "browser-extension-js"
    $CoverageArgs = @(
        "--all", "--src=.",
        "--extension=.js", "--extension=.mjs", "--extension=.cjs",
        "--exclude=tests/**",
        "--reporter=text", "--reporter=html", "--reporter=lcov",
        "--report-dir=../../junit-api-tests/reports/coverage/$ReportName"
    )
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue) -or -not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js and npm were not found. Install Node.js 22.18+ (or 24.3+) and reopen PowerShell."
}
$nodeVersionText = (& node --version).Trim()
if ($nodeVersionText -notmatch '^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)') {
    throw "Could not parse Node.js version: $nodeVersionText"
}
$major = [int]$Matches.major
$minor = [int]$Matches.minor
$nodeSupported = (($major -eq 22) -and ($minor -ge 18)) -or (($major -eq 23) -and ($minor -ge 6)) -or (($major -ge 24) -and (($major -gt 24) -or ($minor -ge 3)))
if (-not $nodeSupported) {
    throw "Node.js 22.18+ (or 24.3+) is required for this coverage runner. Detected $nodeVersionText."
}
if (-not (Test-Path (Join-Path $ProjectDir "package.json"))) {
    throw "package.json was not found at $ProjectDir"
}

$ReportDir = Join-Path $JunitDir "reports\coverage\$ReportName"
New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null

Push-Location $ProjectDir
try {
    Write-Host "Running existing Node test script under c8 coverage (including unvisited source files) ..." -ForegroundColor Cyan
    & npx --yes c8@12.0.0 @CoverageArgs npm test
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}

if ($code -ne 0) {
    throw "Node tests or c8 coverage run failed. Review the console output."
}
Write-Host "JavaScript coverage reports: $ReportDir" -ForegroundColor Green
