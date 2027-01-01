<p align="center">
  <img src="reader/mark.webp" width="84" alt="">
</p>

<h1 align="center">Markbay</h1>

<p align="center">
  <strong>Write Markdown in your browser. Paste a screenshot. Commit both to GitHub.</strong>
</p>

<p align="center">
  English · <a href="README.zh-TW.md" lang="zh-TW">繁體中文</a><br>
  <a href="docs/DEPLOY.md">Deployment</a> ·
  <a href="docs/USER-GUIDE.md">User guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/wdarren/markbay/archive/refs/heads/main.zip">Download main as ZIP</a>
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="Version 1.9.0" src="https://img.shields.io/badge/version-1.9.0-333333"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-555555"></a>
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-333333">
</p>

Markbay is a self-hosted Markdown editor for personal GitHub repositories. Deploy it once on Cloudflare Workers, then edit from a phone or a computer where you cannot install software. Your notes stay in ordinary `.md` files alongside their images. You can also open a local copy in Obsidian.

**One site, one owner.** Each person sets up their own Worker and private GitHub App. You can keep the code public and the notes private.

**New in v1.9.0** · [Read diagrams and equations](docs/USER-GUIDE.md#diagrams-and-equations), follow footnotes and mark key phrases with `==highlights==`. [Preview a linked section](docs/USER-GUIDE.md#link-previews-and-history) before opening it, use Back and Forward, or [create a draft from a vault template](docs/USER-GUIDE.md#note-templates).

![The English editor showing a fictional island itinerary, a table and a packing list](docs/images/editor-en.png)

## Quick start

You need personal GitHub and Cloudflare accounts and a notes repository with at least one commit. Select **Add a README** when creating an empty test repository. Both deployment paths work from a browser.

| Goal | First step | Updates |
| --- | --- | --- |
| Run a personal copy | Choose **Code → Download ZIP** on the desired branch, extract it and open [START-HERE.html](START-HERE.html) locally | Replace the root `worker.js` |
| Maintain a fork | Connect your code repository to [Workers Builds](docs/DEPLOY.md) | Push reviewed changes to the production branch |

1. Create a Worker in [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages). For the ZIP option, replace the sample in **Edit code** with the entire root [worker.js](worker.js) and deploy.
2. Choose one HTTPS address. Register a [GitHub App](https://github.com/settings/apps/new) with that address plus `/auth/callback` as its redirect URI. Install it on selected notes repositories.
3. Set the [five runtime values](docs/DEPLOY.md#4-set-runtime-variables-and-secrets) and deploy the settings. A setup page before this step is expected.
4. Sign in, select a test branch at bottom left and follow the [first-run checks](docs/DEPLOY.md#first-run-checks). You can omit `DEFAULT_REPO` to open the first available repository.

## From screenshot to commit

Paste a screenshot into `Travel/Island.md`. Markbay stages the file beside the note and inserts a relative Markdown link. You can add optional alt text in the brackets.

```markdown
![Morning ridge](assets/Island20261225-061530.webp)
```

Remove the last reference to a new picture to exclude it from the upload and reclaim capacity. Undo restores the reference. Other notes can share the picture. Files already on GitHub are left alone.

Filenames use the note name and Taipei time, with a suffix for collisions. Open **Changes** with Ctrl+S or ⌘S, review the diff and the image, check the branch, and confirm the commit. GitHub receives the batch in one commit.

> [!IMPORTANT]
> **Before confirmation, drafts live only in this tab.** The shortcut opens review. After confirmation, GitHub can receive individual files even if the final commit fails. Wait for a successful push before closing or reloading, especially on mobile.

## What you can do

| Task | How |
| --- | --- |
| Write | Edit visually or in Markdown. Keep filenames separate from H1 headings. Edit YAML, tables, checklists and ordinary Markdown image links. |
| Collect sources | Paste web clips, link YouTube timestamps, quote PDF pages, or insert slide text, tables, images, speaker notes and cropped snapshots. |
| Navigate | Jump through the outline, fold by H1, H2 or H3 and resize or hide the sidebar. |
| Find and connect | Search with `tag:travel path:Drafts [status:ongoing]`. Type `[[` to insert a relative Markdown link or Wikilink. Find backlinks and unlinked mentions. |
| Organize | Preview path updates on moves and renames. Move or delete selected files together. Move each note’s exclusive attachments and leave shared ones in place. |
| Handle conflicts | If the branch advances, refresh from GitHub and resolve conflicting drafts before retrying. |

## Access and data

- **Identity** · `GITHUB_OWNER_ID` limits sign-in to one personal account. Store `GITHUB_CLIENT_SECRET` and `SESSION_SECRET` as Cloudflare secrets.
- **Repositories** · The picker shows authorized repositories owned by that account. App permissions, push access and branch rules determine write access. Protected branches open read-only.
- **Data flow** · Your Worker handles GitHub tokens and passes file contents between your browser and GitHub. An encrypted HttpOnly cookie holds the session. No separate notes database is needed.
- **Indexes** · Markbay checks paths and blob SHAs per branch. You can include the indexes in a commit or push them separately. Readers of the repository can read metadata and search terms in `.markbay/`.
- **Tab memory** · Drafts, staged attachments, YouTube playback positions and PDF page numbers stay in memory for the current workspace. Reloading or closing the tab loses uncommitted work. Markbay does not autosave it to disk or push it on a timer.
- **Leaving** · A repository or branch switch warns about drafts. Use **⋯ → End session** to clear the workspace. On shared devices, choose **Sign out of Markbay** and close all Markbay tabs. The sign-in lifetime is unchanged.

## Limits

| Area | Scope |
| --- | --- |
| Notes | UTF-8 `.md`. Up to 2,500,000 bytes to open and 1,200,000 UTF-16 units per note to commit. Use Markdown mode for custom syntax. |
| Images | Paste, drop or pick PNG, JPEG, WebP or GIF up to 10 MB each after processing. Choose **Original** before inserting a drawing, or keep **Auto WebP** to reduce file size. Note rendering only loads images from the repository. |
| PowerPoint | One local, unencrypted `.pptx` up to 50 MB and 500 slides. Static previews may omit complex graphics. The original stays local. Only material you insert is staged for review. |
| Other files | Read a PDF in Sources. Open repository Word, Excel and PowerPoint files on GitHub. Arbitrary uploads, Git LFS editing and plugin execution are unsupported. |
| Folders | Empty folders use `.gitkeep`. Hidden or unsupported items outside the file list may remain at the old path. |
| Commit | 500 changes plus two indexes of up to 9 MB each. Up to 100 new attachments totaling 50 MB, including attached PDFs up to 6.2 MB each. After confirmation, uploads run in batches. One final request of up to 19,900,000 bytes carries text, indexes and attachment receipts. |
| Scale | Up to 2,000 repositories. Markbay stops if a Git tree exceeds 40,000 entries or GitHub returns an incomplete tree. |

## Roadmap

Ideas for future work include broader browser testing and a guided first commit. These are proposals. See the [changelog](CHANGELOG.md) for implemented changes.

## Contributing

Issues, documentation fixes and pull requests are welcome. Include browser versions, reproduction steps and a short fictional Markdown sample. Remove personal notes, tokens and secrets.

For development use Node.js 24, npm and Git. Run from the project root.

```sh
npm ci
npm test
npm run test:runtime
npm run dry-run
```

- `npm test` builds the app and checks PPTX extraction, Markdown, links, drafts, switching, UI and Git commits in an isolated repository.
- `npm run test:runtime` exercises sign-in and read requests in Miniflare / workerd with simulated GitHub responses. The Wrangler dry run checks packaging without deploying.
- For `npm run test:browser`, provide `playwright-core` and Chromium. Set `CHROME_PATH` to the executable. The tests use fictional data.
- After a build, run individual scenarios with `node tests/v190.mjs rendering inlineEditing`. Other cases are `navigation`, `templates`, `touch` and `offlineErrors`. Set `MARKBAY_BROWSER=webkit` to use an installed Playwright WebKit build. The WebKit long-press check simulates pointer events.
- Edit `reader/` for the workspace, `editor/` for editing, `legacy/` for shared components and vendors, and `worker/` for authentication and GitHub access.

After changing source, run `npm run build`. Workers Builds uses `dist/markbay.js`. Sync the self-contained build with the MIT notice before submitting.

```sh
node -e "require('node:fs').copyFileSync('dist/worker.js','worker.js')"
```

## Preview and license

Mermaid Tiny 11.17.2 (MIT) supports flowcharts and sequence diagrams. Mind maps, architecture diagrams and embedded KaTeX are excluded. MathJax 3.2.2 (Apache-2.0) handles TeX separately. Both engines run locally, loaded only when needed. See [Mermaid](legacy/vendor/mermaid-LICENSE.txt) and the bundled `/vendor/mathjax-LICENSE.txt`.

From an extracted copy with Node.js 24, run `node scripts/preview.mjs` and open the printed local address. Preview drafts reset on reload. PDF.js uses Apache-2.0. The signed-in app serves PDF.js and CMap notices at `/vendor/pdf-LICENSE.txt` and `/vendor/cmaps/LICENSE.txt`.

[MIT](LICENSE). Retain the copyright and permission notices when redistributing. See the separate notices for [Marked](legacy/vendor/marked-LICENSE.txt) and [js-yaml](legacy/vendor/js-yaml.js).

[Deployment](docs/DEPLOY.md) · [User guide](docs/USER-GUIDE.md) · [Troubleshooting](docs/DEPLOY.md#troubleshooting) · [Rollback](docs/DEPLOY.md#maintenance-and-rollback)
