# Conventional Commits

Use this skill whenever creating a Git commit in this repository.

## Commit format

Write each commit subject using:

```text
<type>[optional scope]: <short imperative description>
```

Common types:

- `feat`: add user-facing capability
- `fix`: correct a defect
- `docs`: change documentation
- `refactor`: restructure code without changing behavior
- `test`: add or change tests
- `build`: change dependencies or build tooling
- `ci`: change continuous integration
- `chore`: maintenance that does not fit another type

Keep the subject concise, use imperative wording, and do not end it with a period. Add a body when context or motivation is useful. For breaking changes, append `!` after the type or scope and describe the impact in a `BREAKING CHANGE:` footer.

## Workflow

1. Inspect the working tree and the staged diff.
2. Stage only files belonging to the intended change.
3. Check the staged diff for whitespace errors and unrelated content.
4. Choose the type and optional scope that best describe the change.
5. Create the commit using the format above and report its hash and subject.

Do not rewrite or remove existing commits unless the user explicitly requests history changes.
