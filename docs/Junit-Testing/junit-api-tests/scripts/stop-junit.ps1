$ErrorActionPreference = "Stop"
$JunitDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RepoRoot = (Resolve-Path (Join-Path $JunitDir "..")).Path
$BackendProject = Join-Path $RepoRoot "functional-ui-models-backend"
& docker compose -p mml-junit -f (Join-Path $BackendProject "docker-compose.prod.yml") -f (Join-Path $JunitDir "docker-compose.junit.yml") down
if ($LASTEXITCODE -ne 0) { throw "Docker Compose shutdown failed." }
