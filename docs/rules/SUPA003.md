# SUPA003: .env file not ignored by git

| Severity | Category |
| -------- | -------- |
| high     | secrets  |

## What it detects

Files named `.env` or `.env.*` that are not matched by any `.gitignore` in the project (nested `.gitignore` files and `!negations` are respected). Templates meant to be committed are skipped: `.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `.env.defaults`.

## Why it matters

`.env` files hold the database password, the service role key and payment provider secrets. Without a `.gitignore` entry, a single `git add .` publishes them.

## Fixed

```gitignore
# .gitignore
.env*
!.env.example
```

If the file was already committed, ignoring it now is not enough:

```bash
git rm --cached .env.local
git commit -m "Stop tracking .env.local"
```

Then rotate every secret the file contained, because it is still in the git history.

## Limitations

supalint reads `.gitignore` files. It does not read `.git/info/exclude` or your global git excludes, and it does not yet check whether the file is already tracked by git (see the roadmap).

## References

- [git: gitignore](https://git-scm.com/docs/gitignore)
