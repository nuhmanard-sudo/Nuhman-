# Nuhman-

Personal workspace, set up to work with **Claude** on GitHub.

## What Claude can do here
| How | What happens |
|---|---|
| Comment `@claude ...` on an issue or PR | Claude reads the repo, answers, or writes code and opens a branch/PR |
| Open an issue with the **Ask Claude** template | Claude picks it up automatically |
| Open or update a pull request | Claude posts an automatic code review |
| Start a session at [claude.ai/code](https://claude.ai/code) | Claude works on this repo in the cloud and pushes a branch |

## One-time setup (required for the `@claude` workflows)
The workflows need a credential stored as a repository secret. Pick **one**:

1. **Claude subscription (Pro/Max)** – on your computer run `claude setup-token`, copy the token, then add it at
   *Settings → Secrets and variables → Actions → New repository secret* as **`CLAUDE_CODE_OAUTH_TOKEN`**.
2. **Anthropic API key** – create a key at console.anthropic.com and add it as **`ANTHROPIC_API_KEY`**.

Also make sure the **Claude GitHub App** is installed on this repo: https://github.com/apps/claude

> Shortcut: in Claude Code on your computer, run `/install-github-app` inside this repo — it installs the app and sets the secret for you.

## Projects
- `video/` – generated test video ("Lemo Opuscar"). Rebuild with `python3 video/make_video.py` (needs Python, Pillow, ffmpeg).
- [`kathrika/`](kathrika/README.md) – **Kathrika (കത്രിക)**, a video editor for Android phones and iPhones that writes Malayalam, also with FML fonts.
  To put it on an Android phone: **Actions → Kathrika apps → newest green run → Kathrika-test.apk**
  ([step by step](kathrika/docs/PACKAGING.md#just-try-it-on-an-android-phone)).
