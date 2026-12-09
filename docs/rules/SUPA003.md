# SUPA003: .env file not ignored by git

| Severity                             | Category |
| ------------------------------------ | -------- |
| high (unignored), critical (tracked) | secrets  |

## What it detects

Files named `.env` or `.env.*` that are not matched by any `.gitignore` in the project (nested `.gitignore` files and `!negations` are respected). Templates meant to be committed are skipped: `.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `.env.defaults`.

Files already tracked in Git's index are reported as **critical**, even if a `.gitignore` now covers them. This includes files staged with `git add` before their first commit. Each file produces one finding; untracked, unignored files retain **high** severity.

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

supalint reads `.gitignore` files. It does not read `.git/info/exclude` or your global git excludes.

When Git is available and the scanned folder is inside a repository, supalint queries the index once for env paths. If Git is missing or the query fails (including outside a repository), the tracked-file check is skipped and the existing `.gitignore` check still runs. Only files included in the scan are checked; this does not inspect deleted files or search Git history. A tracked file is reported regardless of its contents, except for the template filenames above.

## References

- [git: gitignore](https://git-scm.com/docs/gitignore)
