---
name: callguard-evidence
description: Record a finished CallGuard stage in the repository evidence log and regenerate the redacted Codex session pack outside the repo.
---

# Record CallGuard evidence

1. Read `AGENTS.md` and update [docs/evidence/README.md](../../../docs/evidence/README.md). Record the deliverables, the checks and measured results, pending checks, and links to source files or PRs. Record the model, reasoning effort and Codex capabilities from available evidence. Label unavailable metadata and planned capabilities. Name the screenshots in `docs/evidence/img/` and mark pending captures as such.
2. From the repository root run `npm run evidence:pack`. For a custom output directory in PowerShell, use `node scripts/codex-evidence-pack.mjs --out ..\callguard-codex-evidence-reviewed`. Use `--codex-home` if the owner keeps rollouts in a separate directory. Check coverage in `index.md` and `sessions.json`. Review chat files for sensitive material before sharing. Keep raw sessions and generated packs outside the repository.
3. Follow the [evidence pack instructions](../../../docs/evidence/README.md#generate-the-codex-session-pack) for the archive and read-only Drive link. If the submission form provides a Codex generation prompt, use that prompt for the submitted pack.
