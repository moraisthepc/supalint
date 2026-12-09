# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- SUPA003 reports Git-tracked env files as critical even when covered by `.gitignore`, with guidance to stop tracking the file and rotate exposed secrets.

## [0.1.0] - 2026-12-07

First public release.

### Added

- `supalint` CLI, runnable with `npx supalint` and no configuration.
- Rules:
  - SUPA001 Supabase service role key exposed to the browser
  - SUPA002 Hardcoded Supabase service role key (JWT `role: service_role` or `sb_secret_`)
  - SUPA003 `.env` file not ignored by git
  - SUPA004 Table without Row Level Security
  - SUPA005 Overly permissive RLS policy
  - SUPA006 `SECURITY DEFINER` function without a fixed `search_path`
  - SUPA007 Public storage bucket
  - SUPA008 API route without an authentication check
  - SUPA009 Missing HTTP security headers
  - SUPA010 Supabase client created with the service key in a client component
  - SUPA011 Table readable with the anon key (opt-in `--live` mode)
- Output formats: pretty (terminal), JSON and SARIF 2.1.0.
- `--fail-on` threshold for CI, `supalint.config.json` and `supalint-ignore` comments.
- GitHub Action with SARIF upload to code scanning.

[Unreleased]: https://github.com/moraisthepc/supalint/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/moraisthepc/supalint/releases/tag/v0.1.0
