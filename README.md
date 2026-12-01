<p align="center">
  <img src="assets/hero.png" alt="ohmydsh — DeepSeek Harness, batteries included." width="100%">
</p>

<p align="center">
  <b>An opinionated, batteries-included setup for <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a>.</b><br>
  One command gives you a studio, a phone app, memory, a live browser, notebooks, automations and 20+ more plugins, wired together and tested as one.
</p>

<p align="center">
  <a href="#see-it-in-action">See it in action</a> ·
  <a href="#install">Install</a> ·
  <a href="#whats-inside">What's inside</a> ·
  <a href="#updating">Updating</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/dsh-0.2.2--rc.5-2447D6?style=flat-square">
  <img alt="Release" src="https://img.shields.io/github/v/release/T3-Venture-Labs-Limited/ohmydsh?style=flat-square&color=2447D6&label=release&include_prereleases">
  <img alt="npm" src="https://img.shields.io/npm/v/@t3labs/ohmydsh?style=flat-square&color=2447D6&label=npm">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-5EEAD4?style=flat-square">
  <img alt="Status: preview" src="https://img.shields.io/badge/status-preview-FFB547?style=flat-square">
</p>

---

DeepSeek Harness is a plugin framework: the core is small and everything else is a plugin. That's great for builders, but a fresh install is bare, and putting together a good setup means finding, vetting, configuring and updating dozens of plugins yourself.

**ohmydsh is that work, done once.** It is the setup we use every day, packaged so you can install it in one line, update it in one command, and roll back if an update ever misbehaves. Think [oh-my-zsh](https://ohmyz.sh) or [oh-my-pi](https://github.com/can1357/oh-my-pi), for DeepSeek Harness.

> [!NOTE]
> DeepSeek Harness is in developer preview. ohmydsh pins one tested DSH release and only moves to a new one after the whole set passes its checks.

## See it in action

<sub>Recorded on a clean demo profile with fictional projects and a scripted demo model, so every run looks the same. Your own models and data take its place when you use it.</sub>

### A full content studio

Type a prompt, get a batch of images, send your favourite to Video as its start frame and watch the clip play. Everything lands in a Gallery you can filter by session, workspace or day, with the prompt, model and lineage of every item.

<p align="center"><img src="assets/demo/studio.gif" alt="Studio: a prompt becomes a 2x2 image batch, one image is sent to Video and the clip plays" width="100%"></p>
<p align="center"><img src="assets/demo/studio-gallery.gif" alt="Studio Gallery: filter by all sessions, this workspace or this session, then open an item's details and lineage" width="100%"></p>

### Use the subscriptions you already pay for

Sign in with Claude, ChatGPT/Codex, GitHub Copilot, Grok or Google once, and use those plans for coding in the chat and for content in Studio, where Grok Imagine and Gemini show as "Included".

<p align="center"><img src="assets/demo/subscriptions.gif" alt="Subscriptions: the providers you can sign in with, and subscription image models listed as Included in Studio" width="100%"></p>

### Generative UI

Ask a data question and the answer arrives as live UI instead of a wall of text: metric cards, a chart and a sortable table you can click through, right in the chat.

<p align="center"><img src="assets/demo/generative-ui.gif" alt="Generative UI: an answer rendered as metric cards, an Orders/Revenue chart and a sortable table" width="100%"></p>

### Subagents that work in parallel

Hand off a task that splits, and the agent runs real subagents side by side. The task tree shows each one working; their results come back into the chat and the main agent folds them into one checklist.

<p align="center"><img src="assets/demo/subagents.gif" alt="Subagents: security, performance and accessibility reviews run in parallel and are summarised into a checklist" width="100%"></p>

### Memory that follows you across chats

Tell it a preference once; a brand-new chat in another workspace already knows it. The Memory Palace keeps every memory in rooms you can browse, search and correct.

<p align="center"><img src="assets/demo/memory.gif" alt="Memory: a preference saved in one chat is recalled and used in a new chat, then shown in the Memory Palace" width="100%"></p>

### Crons, triggers and watchers

Schedule work in plain words ("every morning at 8, send me a crypto news digest"), run an agent when a webhook fires or a file appears, and keep a watcher on anything that matters.

<p align="center"><img src="assets/demo/automations.gif" alt="Automations: a scheduled task created from chat, then the Automation tasks, Triggers and Sentinel pages" width="100%"></p>

### On your desktop and your phone

A native desktop app for Windows, macOS and Linux, and a phone app that is a remote control for the work running on your computer: pick up any session, send a follow-up and watch it land on both screens.

<p align="center"><img src="assets/demo/desktop-app.gif" alt="The native ohmydsh desktop app starting up and continuing a session" width="100%"></p>
<p align="center"><img src="assets/demo/phone-app.gif" alt="Pairing a phone by QR code, then continuing the same session from the phone while the desktop updates live" width="100%"></p>

## Install

> [!NOTE]
> **First release pending.** The installer downloads `@t3labs/ohmydsh` from npm, which exists once `v0.1.0` is released; until then the one-liner below fails with a clear message. From a checkout, `pnpm install && node packages/cli/bin/omd.js setup --dev` works today. See [docs/DESIGN.md](docs/DESIGN.md) for the plan.

```sh
curl -fsSL https://raw.githubusercontent.com/T3-Venture-Labs-Limited/ohmydsh/main/install.sh | sh
```

Then start it:

```sh
omd            # opens the web UI
```

What the installer does:

1. Checks for Node.js 24 and installs the pinned DeepSeek Harness version if you don't have it.
2. Creates a separate DSH profile called **`omd`**. Your existing `web` profile, sessions and settings are left alone.
3. Installs the core plugin set into that profile, at versions that were tested together.
4. Runs `omd doctor` and tells you what still needs you (a model login, optional API keys).

Prefer to look before you run? Read [`install.sh`](install.sh) first, or install by hand:

```sh
npm install -g @t3labs/ohmydsh
omd setup
```

### Apps

Prefer an app to a terminal? ohmydsh ships a **desktop app** and an **Android app** that links to it by QR code.

> [!NOTE]
> **Coming with the first release.** The download buttons below start working when the first version tag is built. See [docs/APPS.md](docs/APPS.md) for everything, including how to build them today.

<p align="center">
  <a href="https://github.com/T3-Venture-Labs-Limited/ohmydsh/releases/latest"><img alt="Download for Windows" src="https://img.shields.io/badge/Windows-download-2447D6?style=for-the-badge&logo=windows&logoColor=white"></a>
  <a href="https://github.com/T3-Venture-Labs-Limited/ohmydsh/releases/latest"><img alt="Download for macOS" src="https://img.shields.io/badge/macOS-download-2447D6?style=for-the-badge&logo=apple&logoColor=white"></a>
  <a href="https://github.com/T3-Venture-Labs-Limited/ohmydsh/releases/latest"><img alt="Download for Linux" src="https://img.shields.io/badge/Linux-download-2447D6?style=for-the-badge&logo=linux&logoColor=white"></a>
  <a href="https://github.com/T3-Venture-Labs-Limited/ohmydsh/releases/latest"><img alt="Download the Android APK" src="https://img.shields.io/badge/Android-APK-5EEAD4?style=for-the-badge&logo=android&logoColor=0A0A0A"></a>
</p>

- **Desktop** (Windows, macOS, Linux): DSH and the plugin set in their own window, with a tray icon. No Node, no terminal. The first start installs everything (a few minutes).
- **Android**: open **Settings → Phone app → Pair a phone** in DSH, scan the QR code with the ohmydsh app, and your computer's DSH opens full-screen on the phone, over Tailscale or your Wi-Fi.
- The desktop builds are **not code-signed yet**, so Windows and macOS ask you to confirm the first start: [how](docs/APPS.md#installing-the-desktop-app).

## What's inside

Everything below is installed and enabled by default unless marked *optional*.

### Built by us

| | Plugin | What it does |
|---|---|---|
| 🎨 | **Studio** | A personal image and video studio: generate, edit, inpaint, outpaint, upscale, animate. Its gallery also collects every image and video your agent makes in any chat. |
| 📱 | **Phone app** | Install DSH on your phone as an app, with push notifications for approvals, questions and finished replies, and a share target. |
| 🖱️ | **Browser takeover** | Watch the agent's browser live and take control to sign in or solve a captcha, then hand it back. |
| 💬 | **Review comments** | Highlight text in a doc, PDF, deck, sheet, code file or chat reply and leave a comment for the agent. |
| ⌨️ | **Keys** | Answer approval and question cards from the keyboard: `1`–`3`, `Enter`, `Esc` on an approval, `1`–`9`, arrows, `Enter` on a question, `Ctrl+Alt+J` jumps to the card that is waiting. |
| 🏷️ | **Brand** | ohmydsh's logo, name, tab title and icons instead of DeepSeek Harness's, with a "Built on DeepSeek Harness" credit in Settings. |
| 🧠 | **Skill studio** | See, edit and switch off agent skills; the agent can propose new skills for you to approve. |
| 📓 | **Notebook** | Jupyter notebooks in the sidebar, sharing one kernel between you and the agent. |
| ⚡ | **Triggers** | Event automations: a webhook, a new file or a Composio event opens a chat that runs a prompt. |
| 💸 | **Automation models** | Scheduled tasks and background wake-ups run on a cheaper model, then switch back. |

### Hand-picked from the community

| Area | Plugins |
|---|---|
| Models and memory | `dsh-plugin-subscriptions` (use your ChatGPT, Claude, Grok, Copilot or Google subscription), `@kenz1117/dsh-engram` (long-term memory), `dsh-context`, `dsh-model-logos` |
| Workspace | `dsh-better-sidebar`, `@changfenhuang/dsh-genui`, `dsh-marktext`, `@orderg-x/dsh-video-preview`, `@zseven-w/dsh-openpencil`, `dsh-output-styles` |
| Keyboard | `dsh-composer-history`, `@hellokidder/dsh-hotkey` |
| Automation | `dsh-sentinel`, `dsh-notify-me` |
| Browser | `@t3labs/ohmydsh-agent-browser` (our build of `dsh-agent-browser` with a small draggable browser button; see `packages/agent-browser/UPSTREAM.md`) |

Every community plugin is used as published and credited to its authors. Where we needed a fix, we sent it upstream first.

### Optional packs

Some plugins only make sense if you use a particular service or desktop. Add them when you want them:

```sh
omd add composio     # Composio apps and triggers (needs the Composio CLI)
omd add langfuse     # Langfuse tracing for every agent turn (needs Langfuse keys)
omd add parallel     # web search and fetch through Parallel (needs PARALLEL_API_KEY)
omd add omarchy      # follow your Omarchy theme + a floating quick-prompt HUD
```

## Updating

```sh
omd update           # move to the newest tested set
omd rollback         # go back to the previous set
omd doctor           # check that everything is installed and healthy
```

`omd update` installs a new set into a fresh copy of your profile, checks that DSH starts with it, and only then switches over. If anything fails, nothing changes. Your sessions, settings, logins and anything you added yourself are never touched.

Plugins you install on top of ohmydsh stay yours: `omd update` keeps them and only manages the ones it installed.

## Commands

```text
omd                  start the web UI (same as: dsh omd)
omd setup            first-time install, or repair an existing install
omd add <pack>       add an optional pack
omd remove <pack>    remove an optional pack
omd update           update to the newest tested set
omd rollback         return to the previous set
omd doctor           health check: versions, plugins, logins, keys
omd list             show installed plugins and versions
```

## How it works

ohmydsh is a thin layer over DeepSeek Harness, not a fork.

- **One manifest decides everything.** [`ohmydsh.json`](ohmydsh.json) lists the DSH version and the exact version of every plugin, ours and the community's. A release of ohmydsh is just a new tested version of that file.
- **Our plugins live in this repo** under [`packages/`](packages), built and released together. Each is published to npm as `@t3labs/ohmydsh-<name>` (the command itself is `@t3labs/ohmydsh`), so DSH's own plugin page can show and update it.
- **Community plugins stay upstream.** They're installed from npm at the pinned version. When we need a change, we open a pull request there rather than keep a fork.
- **A profile, not a patch to your system.** Everything goes into the `omd` DSH profile, configured by one layered settings file, with your own overrides kept in a separate file that updates never rewrite.
- **Tested as a set.** CI installs the whole manifest into a clean profile, boots DSH, and checks that every plugin loads before a release is published. A weekly job tries the newest community versions and opens a pull request when they pass.

```text
DeepSeek Harness (pinned)
  └─ profile "omd"
       ├─ ohmydsh defaults           ← from this repo, replaced on update
       ├─ plugins from ohmydsh.json  ← ours + community, exact versions
       └─ your overrides             ← never touched by updates
```

## Repository layout

```text
ohmydsh/
├─ install.sh            one-line installer
├─ ohmydsh.json          the tested set: DSH version + every plugin version
├─ packages/
│  ├─ cli/               the `omd` command
│  ├─ kit/               shared UI kit used by our plugins
│  ├─ studio/  pwa/  notebook/  triggers/  …   our plugins
├─ profile/              default settings for the omd profile
└─ assets/               logo and artwork
```

## Contributing

Issues and pull requests are welcome. A change to one plugin is a pull request against this repo; CI tests it together with the rest of the set. See [CONTRIBUTING.md](CONTRIBUTING.md).

If you've built a DSH plugin you think belongs in the default set, open an issue with a link to it.

## Credits

ohmydsh exists because of the people who built DeepSeek Harness and the community plugins it ships. Each plugin keeps its own licence; see [NOTICE](NOTICE).

Made by [T3 Venture Labs](https://github.com/T3-Venture-Labs-Limited). Not affiliated with or endorsed by DeepSeek.

## License

[MIT](LICENSE)
