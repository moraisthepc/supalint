# Security policy

## Reporting a vulnerability in supalint

Please **do not open a public issue** for security problems in supalint itself.

Report them privately through GitHub: go to the [Security tab](https://github.com/moraisthepc/supalint/security) and click **Report a vulnerability**. You should get a first answer within 7 days.

Useful things to include: the supalint version, what you ran, what happened, and why it is a security problem.

Examples of what counts:

- supalint executing code from the scanned project, or writing outside the output file you asked for
- `--live` mode sending data anywhere other than the `--url` you gave it, or sending a request that is not a read
- the report or logs exposing a secret in full

## A rule missed something, or flagged something it should not

That is not a vulnerability in supalint. Please open a regular [issue](https://github.com/moraisthepc/supalint/issues/new/choose), and **remove real keys, URLs and personal data** from the example first.

## Supported versions

Only the latest minor version receives fixes.

## Scope of the tool

supalint is a static linter with an optional read-only live check. It finds common mistakes; it does not prove that an application is secure. Use `--live` only against projects you own or are authorized to test.
