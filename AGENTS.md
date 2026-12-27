## Agent skills

### Issue tracker

Issues and specs live as Markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: use the root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

## Folio interface and releases

- Every feature or option that changes reader-facing text must update all languages in `prototype/locales/` in the same change. Include tooltips, errors, accessible labels, confirmations and empty states. Use `t`, `rich`, `count` or a stable `msg` label as described in the README.
- Keep the reader’s data and stored identifiers independent of translation. Preserve old backup support. Verify translated text in a longer language and a non-Latin script.
- Run `npm run check:translations`, `npm test` and `npm run test:browser` before publishing. Bump the release version in `package.json` and its lockfile together. Check that the website and both extracted ZIPs show the same Folio version and start with empty libraries.
- Keep the website and `Folio.zip` browser-only. The optional server shares the interface and backup format. Build `Folio-Server.zip` with `npm run package:server` and keep it out of the Pages directory. Exercise a backup round trip across both storage options when changing persisted data. See `docs/adr/0001-library-storage.md`.
