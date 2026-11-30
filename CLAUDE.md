# CLAUDE.md

Guidance for Claude (Claude Code, the Claude GitHub App and the `@claude` GitHub Action) when working in this repository.

## About this repo
- Owner: nuhmanard-sudo
- Purpose: personal workspace for experiments and creative projects (e.g. generated videos).

## Layout
- `video/` – video generation scripts and rendered output.
  - `make_video.py` – builds `lemo_opuscar.mp4` with Pillow + ffmpeg. Run: `python3 video/make_video.py`
- `.github/workflows/` – Claude automation (see README).

## Working rules
- Work on a feature branch and open a pull request; don't push straight to the default branch.
- Keep commits small, with clear messages explaining *why*.
- Never commit secrets (API keys, tokens, `.env` files).
- When adding a script, document how to run it in this file or the README.
- Large binary outputs (videos > 50 MB) should not be committed; use releases or external storage.
