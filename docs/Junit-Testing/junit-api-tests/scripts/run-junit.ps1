param(
    [switch]$KeepServices
)

$ErrorActionPreference = "Stop"
$JunitDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RepoRoot = (Resolve-Path (Join-Path $JunitDir "..")).Path
$BackendProject = Join-Path $RepoRoot "functional-ui-models-backend"
$ExampleEnv = Join-Path $BackendProject ".env.example"
$LocalEnv = Join-Path $BackendProject ".env"
$ComposeBase = Join-Path $BackendProject "docker-compose.prod.yml"
$ComposeOverlay = Join-Path $JunitDir "docker-compose.junit.yml"

if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    throw "Java was not found. Install JDK 17+ and reopen PowerShell."
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker CLI was not found. Install Docker Desktop and reopen PowerShell."
}
if (-not (Get-Command mvn -ErrorAction SilentlyContinue)) {
    throw "Maven was not found. Install Maven 3.9+ and ensure mvn is on PATH."
}
if (-not (Test-Path $LocalEnv)) {
    Copy-Item $ExampleEnv $LocalEnv
    Write-Host "Created functional-ui-models-backend/.env from .env.example. The JUnit Compose overlay supplies safe stub-mode test values." -ForegroundColor Yellow
}

$composeFiles = @("compose", "-p", "mml-junit", "-f", $ComposeBase, "-f", $ComposeOverlay)
$stackAttempted = $false
$testExitCode = 1

try {
    Write-Host "Starting Mad Eye Moody Lens services in deterministic stub mode..." -ForegroundColor Cyan
    $stackAttempted = $true
    & docker @composeFiles up -d --build
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed to start the test stack. Partial containers will be cleaned up." }

    $ready = $false
    for ($attempt = 1; $attempt -le 90; $attempt++) {
        try {
            $response = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:8000/api/v1/ready" -TimeoutSec 3
            if ($response.StatusCode -eq 200) {
                $ready = $true
                break
            }
        } catch {
            # Services are still starting; retry.
        }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) {
        & docker @composeFiles ps
        throw "API readiness did not become healthy within 180 seconds. Inspect Docker logs."
    }

    Write-Host "API is ready. Running JUnit 5 tests..." -ForegroundColor Cyan
    Push-Location $JunitDir
    try {
        & mvn -B "-Dapi.baseUrl=http://127.0.0.1:8000" clean test
        $testExitCode = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    if ($testExitCode -ne 0) {
        throw "JUnit tests failed. See junit-api-tests/target/surefire-reports/."
    }
    Write-Host "JUnit tests passed. Reports: junit-api-tests/target/surefire-reports/" -ForegroundColor Green
} finally {
    if ($stackAttempted -and -not $KeepServices) {
        Write-Host "Stopping JUnit test services (persistent volumes are retained)..." -ForegroundColor DarkCyan
        & docker @composeFiles down
    } elseif ($stackAttempted) {
        Write-Host "Services left running because -KeepServices was specified." -ForegroundColor Yellow
    }
}

if ($testExitCode -ne 0) { exit $testExitCode }
