<#
  sync.ps1 - copy the working folder into the repo, verify it, stage it, push it.

  Why this exists: the working folder (OneDrive) and the git repo (dev) are two
  different places. Copying files by hand, one list at a time, meant changes sat
  uncopied and unpushed for whole sessions while the deployed site stayed old.
  This syncs everything at once so nothing depends on remembering a file list.

  Usage:
      .\sync.ps1 -Message "what changed"
      .\sync.ps1 -Message "quick fix" -SkipBuild

  It refuses to push if the tests fail, the build fails, or anything from
  business/ has reached the index.

  Written without backtick escapes on purpose - they are the usual cause of
  "string is missing the terminator" in a script like this.
#>

param(
  [Parameter(Mandatory = $true)][string]$Message,
  [switch]$SkipBuild
)

$src = 'C:\Users\1234k\OneDrive\Desktop\Pitcher'
$dst = 'C:\Users\1234k\dev\pitcher'

function Fail($m) {
  Write-Host ''
  Write-Host "  STOPPED: $m" -ForegroundColor Red
  Write-Host ''
  exit 1
}

function Step($m) {
  Write-Host ''
  Write-Host "== $m" -ForegroundColor Cyan
}

# ---------- 1. copy ----------
# /XD business is the important one: business docs must never reach the repo.
# No /MIR - mirroring would delete .git and anything the repo has that the
# working folder does not.
Step "Copying to $dst"

$excludeDirs  = @('business', '.git', 'node_modules', '.venv', 'venv',
                  '.next', '__pycache__', '.pytest_cache', '.mypy_cache')
$excludeFiles = @('*.pdf', '*.xlsx', '*.docx', '.env', '*.tmp',
                  'desktop.ini', 'Thumbs.db')

robocopy $src $dst /E /R:1 /W:1 /NFL /NDL /NJH /NJS /XD $excludeDirs /XF $excludeFiles | Out-Null
if ($LASTEXITCODE -ge 8) { Fail "robocopy failed with code $LASTEXITCODE" }
Write-Host '  copied' -ForegroundColor Green

# ---------- 2. verify ----------
Step 'Backend tests'
Set-Location (Join-Path $dst 'backend')
python -m pytest tests/ -q
if ($LASTEXITCODE -ne 0) { Fail 'backend tests failed. Nothing has been staged.' }

if (-not $SkipBuild) {
  Step 'Frontend build'
  Set-Location (Join-Path $dst 'frontend')

  # node_modules is excluded from the copy on purpose - it is huge and platform
  # specific. So a release that adds a dependency brings the new package.json
  # across and leaves the old node_modules behind, and the build fails on a
  # package that genuinely is not there. Install when package.json is newer.
  $pkg = Get-Item 'package.json'
  $mods = Get-Item 'node_modules' -ErrorAction SilentlyContinue
  if (-not $mods -or $pkg.LastWriteTime -gt $mods.LastWriteTime) {
    Write-Host '  package.json changed - running npm install' -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) { Fail 'npm install failed.' }
  }
  npm run build
  if ($LASTEXITCODE -ne 0) { Fail 'frontend build failed. Nothing has been staged.' }
}

# ---------- 3. stage ----------
# By directory name, never "git add ." - that is how business docs reached a
# public repo for 49 commits on ResumeForge.
Step 'Staging'
Set-Location $dst
git add backend/app backend/tests backend/migrations backend/.env.example backend/requirements.txt
git add backend/Dockerfile backend/pytest.ini backend/.gitignore
git add frontend/app frontend/components frontend/lib
git add frontend/package.json frontend/tsconfig.json frontend/next.config.mjs
git add frontend/postcss.config.mjs frontend/tailwind.config.ts frontend/.gitignore
git add .gitignore CLAUDE.md README.md RUN.md RESTART.md RUNBOOK.md DEPLOY.md DESIGN.md ARCHITECTURE.md SCHEMA.md
git add sync.ps1

# ---------- 4. the check that matters ----------
Step 'Leak check'
$pattern = 'business/|node_modules|\.venv|_Master_Context|Build_Plan'
$leak = git ls-files | Select-String -Pattern $pattern
if ($leak) {
  Write-Host $leak -ForegroundColor Red
  Fail 'the above are tracked and should not be. Fix .gitignore before pushing.'
}
Write-Host '  clean - nothing sensitive is tracked' -ForegroundColor Green

Step 'About to commit'
git status --short

Write-Host ''
$reply = Read-Host 'Push this? (y/n)'
if ($reply -ne 'y') {
  Write-Host ''
  Write-Host '  Left staged, not committed.'
  Write-Host ''
  exit 0
}

git commit -m $Message
git push

Step 'Deployed commit should be'
git rev-parse --short HEAD
Write-Host '  Render and Vercel redeploy automatically. Backend takes 5-10 min.'
Write-Host ''
