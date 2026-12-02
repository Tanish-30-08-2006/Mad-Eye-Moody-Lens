$ErrorActionPreference = "Stop"
$JunitDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RepoRoot = (Resolve-Path (Join-Path $JunitDir "..")).Path
$BackendDir = Join-Path $RepoRoot "functional-ui-models-backend\backend"
$ReportDir = Join-Path $JunitDir "reports\coverage"
New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw "Python was not found. Activate the backend virtual environment and retry."
}

Push-Location $BackendDir
try {
    python -c "import pytest_cov" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Installing pytest-cov into the active Python environment..." -ForegroundColor Cyan
        python -m pip install pytest-cov
        if ($LASTEXITCODE -ne 0) { throw "Could not install pytest-cov." }
    }

    Write-Host "Running the existing backend Pytest suite with line and branch coverage..." -ForegroundColor Cyan
    python -m pytest -v `
        --cov=app `
        --cov-branch `
        --cov-config="$JunitDir\coverage\.coveragerc" `
        --cov-report=term-missing `
        --cov-report="html:$ReportDir\backend-html" `
        --cov-report="xml:$ReportDir\backend-coverage.xml" `
        --cov-report="json:$ReportDir\backend-coverage.json"
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}

if ($code -ne 0) {
    throw "Backend tests or coverage run failed. Review the console output."
}
Write-Host "Backend coverage reports: $ReportDir" -ForegroundColor Green
