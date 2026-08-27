# Pitcher

> Status: **pre-validation.** No product decision made. Nothing here is committed to yet.

## Before any code is written

This project does not get built until it clears `business/00-problem-statement.md`.
That file is not paperwork — it's the step that was skipped before ResumeForge, and
skipping it cost a full product build.

## Repo rules

- **Never `git add .`** — stage by name: `git add path/to/file.py`
- `business/` is gitignored. Strategy, outreach lists and target lists never enter the repo.
- Secrets live in `.env` (gitignored). `.env.example` documents the shape, never the values.
- Private repo by default. The moat is users, data and distribution — not source secrecy.

## Do not develop in OneDrive

This folder is currently at `C:\Users\1234k\OneDrive\Desktop\Pitcher`. OneDrive sync caused
half-synced file truncation and lock files on the last project. Move the working repo out
before running `git init`:

```powershell
mkdir C:\Users\1234k\dev
robocopy "C:\Users\1234k\OneDrive\Desktop\Pitcher" "C:\Users\1234k\dev\pitcher" /E
cd C:\Users\1234k\dev\pitcher
git init
git add .gitignore CLAUDE.md README.md .env.example
git commit -m "Initial scaffold"
```

Verify `business/` is excluded before the first commit:

```powershell
git status --short
git check-ignore -v business/
```

`git status` must show no `business/` entries. If it does, stop and fix `.gitignore`.

## Setup

```powershell
cp .env.example .env
# fill in .env, then generate the session secret:
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

## Layout

```
CLAUDE.md              standing context for AI sessions in this folder
.gitignore
.env.example
business/              GITIGNORED — strategy, validation, context
  00-problem-statement.md
  01-decision-log.md
  context/
```
