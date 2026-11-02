---
inclusion: always
---

# Hackathon compliance (Kiroween 2026)

Breaking one of these can disqualify the submission. Source: `docs/hackathon/rules.md`.

## Never

- Copy code, assets or content from earlier projects (`swipedeck-template`, Kiro Swipper, No Vibe No Code, Kiroween 2025 entries). Write it fresh. If a third-party snippet or library is used, record it in the README's "Prior work disclosure" or in `package.json`.
- Add `.kiro/` or any of its subfolders to `.gitignore`.
- Commit secrets, tokens or `.env` files. Use `.env.example` with placeholder values.
- Use copyrighted images, fonts, music, logos or third-party trademarks without a license that allows it. Prefer generated, CC0 or self-made assets.
- Add anything that requires a paid account or login for judges to try the apps.

## Always

- Keep each app runnable from a clean clone using the README steps.
- Keep each app deployable as a static site at its own public URL (its own path on the shared site counts). Judges must be able to use it free, without a login, until Jan 29, 2027.
- Put dataset attribution in the app's `ATTRIBUTION.md` and respect the license (ODbL, CC BY-SA, CC0).
- Write all user-facing text, docs and the demo in English.
- Keep the two apps in their own top-level folders: `foodsense-app/` and `traveltaste-app/`.

## Dates

- Request the Kiro credits by Dec 1, 12:00 PT. Submission closes **Dec 4, 14:00 PT (23:00 CET)**, with no edits afterwards.
- The repo stays private until submission week. Make it public, with the license visible in About, before submitting.
