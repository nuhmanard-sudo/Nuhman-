# CLAUDE.md

Guidance for Claude (Claude Code, the Claude GitHub App and the `@claude` GitHub Action) when working in this repository.

## About this repo
- Owner: nuhmanard-sudo
- Purpose: personal workspace for experiments and creative projects (e.g. generated videos).

## Layout
- `video/` – video generation scripts and rendered output.
  - `make_video.py` – builds `lemo_opuscar.mp4` with Pillow + ffmpeg. Run: `python3 video/make_video.py`
- `kathrika/` – Kathrika, a Malayalam-first video editor for phones (web page, Android and iPhone app from one TypeScript code base).
  - What is where, the commands and the tools: `kathrika/README.md`. Building and publishing the apps: `kathrika/docs/PACKAGING.md`.
  - In `kathrika/`: `npm ci`, then `npm run dev`. Before a commit: `npm run typecheck && npm test`, and `npm run e2e` (or the parts that a
    change touches, for example `npm run e2e -- tools phone:edit`).
  - Every word on screen is in `src/ui/i18n.ts`, in English and Malayalam. New words need both.
  - Only fonts with an open licence may be committed. FML and ML-TT fonts must not be.
  - After changing or adding effects, transitions, filters, text looks, stickers and the like run `KEEP=1 npm run e2e -- looks`, and look at the difference in `tests/looks/looks.json`: only what was meant to change may be in it.
  - After changing sound effects run `node tools/sound-lengths.mjs`, after changing names of recorded ones (`tools/sounds/names.txt`) `node tools/sounds.mjs`, after changing packages `node tools/licenses.mjs`.
- `.github/workflows/` – Claude automation (see README), and `kathrika-apps.yml` and `kathrika-iphone.yml`, which check Kathrika, build its test apps and try them on simulated phones after every push.

## Working rules
- Work on a feature branch and open a pull request; don't push straight to the default branch.
- Keep commits small, with clear messages explaining *why*.
- Never commit secrets (API keys, tokens, `.env` files).
- When adding a script, document how to run it in this file or the README.
- Large binary outputs (videos > 50 MB) should not be committed; use releases or external storage.
