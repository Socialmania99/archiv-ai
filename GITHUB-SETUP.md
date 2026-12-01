# Put Archiv AI on GitHub (step by step)

You need a free GitHub account and Git installed (`git --version`).

## 1. Create the repository
1. Sign in as **socialmania99** and go to https://github.com/new
2. **Repository name:** `archiv` (the site URL becomes `https://www.socialmania99.com/archiv-ai/`)
3. **Description:** `Export ChatGPT, Claude, Gemini and 230+ AI chats to PDF, Word, Markdown, Notion and Obsidian. Private, on-device, open source.`
4. Choose **Public** (GitHub Pages is free for public repos).
5. Leave "Add a README", ".gitignore" and "license" **unchecked** (the project already has them).
6. Click **Create repository**.

## 2. Edit one line, then push
Unzip the project, open a terminal inside the `archiv-ai` folder, then:

```bash
# docs/config.js and README.md already use your username (socialmania99).
# If you name the repo differently, edit docs/config.js: window.ARCHIV_AI_REPO = 'socialmania99/<repo>';

git init -b main
git add .
git commit -m "Initial commit: Archiv AI 1.1.5"
git remote add origin https://github.com/socialmania99/archiv-ai.git
git push -u origin main
```
GitHub asks you to sign in. Use a **personal access token** as the password (Settings › Developer settings › Personal access tokens, scope `repo`), or sign in with GitHub CLI: `gh auth login`.

## 3. Turn on the website (GitHub Pages)
1. Repo › **Settings** › **Pages**.
2. **Source:** Deploy from a branch. **Branch:** `main`, folder **/docs**. Save.
3. After about a minute the site is live at `https://www.socialmania99.com/archiv-ai/`. The privacy policy is at `.../archiv-ai/privacy.html`.

## 4. Fill in the repo page
- **About** (gear icon, top right of the repo): paste the description, set the website to the Pages URL, add topics: `chrome-extension`, `browser-extension`, `chatgpt`, `claude`, `gemini`, `export`, `pdf`, `markdown`, `notion`, `obsidian`, `privacy`.
- **Social preview** (Settings › General): upload `store/assets/promo-marquee-1400x560.png`.
- Turn on **Issues** (Settings › General › Features). The site and privacy policy point to Issues for contact.

## 5. Publish a release (the install download)
The workflow in `.github/workflows/release.yml` builds the zip when you push a version tag:
```bash
git tag v1.1.5
git push origin v1.1.5
```
Open the **Actions** tab to watch it run. When it finishes, **Releases** › v1.1.5 contains `archiv-ai-1.1.5.zip`. The website's "Download" link points to the latest release. (Before your first release, that link shows "not found": that is expected.)

## 6. Later changes
```bash
git add -A && git commit -m "Describe the change" && git push
```
The site updates itself a minute after each push. Bump `version` in `manifest.json` before each new tag.

## Notes
- **Name check:** search the Chrome Web Store and GitHub for "Archiv AI" before you publish publicly.
- **Logos:** the files in `icons/tools/` are trademarks of their owners. They are used only to identify services; the LICENSE says they are not covered by MIT. If an owner objects, delete that file and run again.
- **Chrome Web Store:** upload `dist/archiv-ai-<version>.zip` (build with `bash tools/build-store.sh`). The listing text and screenshots are in `store/`. The privacy policy URL to enter there is your Pages URL + `privacy.html`.
- Keep `docs/` as the site folder: renaming it breaks Pages.
