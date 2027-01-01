# Deploy Markbay v1.9.0

English · [繁體中文](DEPLOY.zh-TW.md)　|　[Home](../README.md) · [User guide](USER-GUIDE.md) · [Changelog](../CHANGELOG.md)

For a new site, choose one path in step 1 and complete steps 2–4. For a running site, skip to [Upgrading](#upgrading). Both paths work in a browser with personal GitHub and Cloudflare accounts. You can use the included workers.dev address.

## Separate the two grants

| Integration | Grant access to | What it does |
| --- | --- | --- |
| Cloudflare GitHub integration, only for Workers Builds | The Markbay **code** repository | Builds and deploys your Worker |
| Your own private GitHub App, for both methods | Selected **notes** repositories | Signs you in, reads files and pushes commits you confirm |

Keep your notes repository private if appropriate. Start with a private test repository or create a branch such as `markbay-test`. Add a README to initialize an empty repository. Only the configured owner can sign in to this deployment.

## 1. Deploy the code

### A. Single file with manual updates

1. On the branch you want to install, choose **Code → Download ZIP**. Extract it and open [START-HERE.html](../START-HERE.html) locally.
2. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), choose **Create application** and start with a Hello World Worker. Name it `markbay` and deploy.
3. Open the root [worker.js](../worker.js) as plain text. Copy the entire prebuilt file into the new Worker's **Edit code** window, replacing the example, and choose **Deploy**. Individual modules under `worker/` require a build.
4. The **Finish setting up Markbay** page means the code is running. Continue with step 2.

### B. Workers Builds with automatic updates

Fork the project or place the complete project at the root of a GitHub repository you control. Restrict who can change the code and build settings.

1. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) create a Worker by importing from GitHub. For an existing Worker, verify its identity and connect the repository under **Settings → Builds**.
2. Grant Cloudflare access to the code repository. Select it and check the settings below.
3. Choose **Deploy** and wait for both build and deploy to succeed. A setup page with HTTP 503 is expected until the runtime settings are complete.

| Setting | Value |
| --- | --- |
| Worker name | `markbay` to match `name` in `wrangler.jsonc` |
| Production branch | `main` |
| Root directory | Default repository root |
| Build command | `npm test` includes the build and offline tests |
| Deploy command | `npx wrangler deploy` |
| Node version | `.node-version` specifies 24. If you set `NODE_VERSION`, use `24` |
| Other branches | Disable automatic preview builds for a personal site |

Keep automatic dependency installation enabled. The entry point `dist/markbay.js` includes the frontend. No Pages output directory or deployment token in GitHub is required.

## 2. Choose one sign-in address

Open the Worker's **Domains** or **Settings → Domains & Routes**. Enable the production workers.dev address or use **Add Domain** / **Add → Custom Domain** for an unused hostname in a Cloudflare-managed zone. Leave existing sites' DNS records intact. Wait for the domain and certificate to be ready.

Replace the example below with your actual HTTPS origin. Omit the trailing slash.

| Purpose | Example |
| --- | --- |
| Homepage URL and `APP_ORIGIN` | `https://notes.example.org` |
| Redirect URI (Callback URL) | `https://notes.example.org/auth/callback` |

Markbay accepts only that origin. A 403 on an alternate workers.dev address is expected when you choose a custom domain. If you move the site, update the homepage, redirect URI and `APP_ORIGIN` together and sign in again.

## 3. Create and install a private GitHub App

1. Open [New GitHub App](https://github.com/settings/apps/new) under your personal account. Use a unique name such as `Markbay-YOUR_LOGIN`. Find it later under **Settings → Developer settings → GitHub Apps**.
2. Enter the homepage and exact **Redirect URI** or **Callback URL** from step 2. Leave **Allow wildcard matching**, **Request user authorization (OAuth) during installation** and **Device Flow** unchecked. Keep token expiration enabled and leave Setup URL empty. Users start sign-in on Markbay.
3. Clear **Active** under **Webhook**. No events are needed.
4. Set **Repository permissions → Contents** to **Read and write** for editing, or **Read-only** for reading. Keep the automatic **Metadata → Read-only** grant. Leave other permissions off. These grants cover every repository selected for this installation.
5. Choose **Only on this account** and create the app.
6. In **General**, copy the **Client ID**. The App ID and Installation ID have different purposes. Choose **Generate a new client secret** and store the value immediately in a password manager. Markbay requires neither a private key nor a personal access token.
7. Use **Install App → Install** on your own account. Choose **Only select repositories**, select the notes repositories and finish installation. Change the list later via **Configure** under [Installed GitHub Apps](https://github.com/settings/installations). Approve updated permissions when prompted.

## 4. Set runtime variables and secrets

Use **Workers & Pages → markbay → Settings → Variables and Secrets → Add** in the production runtime. The build environment is separate. Keep secrets out of chat, source files, GitHub and `wrangler.jsonc`.

| Name | Type | Value |
| --- | --- | --- |
| `APP_ORIGIN` | Text | HTTPS origin from step 2 without a trailing slash |
| `GITHUB_OWNER_ID` | Text | Visit `https://api.github.com/users/YOUR_LOGIN` with your login substituted. Copy the top-level numeric `id` as decimal text |
| `GITHUB_CLIENT_ID` | Text | Client ID from step 3 |
| `GITHUB_CLIENT_SECRET` | Secret | Client secret from step 3 |
| `SESSION_SECRET` | Secret | Generate an independent random string in a password manager. Use at least 32 characters, preferably 64 |
| `DEFAULT_REPO` | Optional text | `owner/repository` without a URL, branch or `.git`. Omit to use the first available repository |

Save and deploy the settings. Visit the configured address and choose **Sign in with GitHub**. Markbay opens the default branch without writing. Select your test branch at bottom left before editing.

## Upgrading

Commit valuable drafts before reloading. Record your current Worker version for rollback. To test unreviewed changes, use a separate Worker, a test GitHub App and a test notes repository with independent credentials.

When upgrading from v1.0 through v1.8.1, keep the same app, redirect URI and five required runtime values. Deploy the updated root `worker.js` or merge reviewed code into the production branch for Workers Builds. No new GitHub permissions, D1, KV or notes migration are needed.

1. Verify **v1.9.0** and switch between English, Traditional Chinese and Automatic under **⋯ → Language · 語言**.
2. Open a test repository and watch **Index**. The first run reads Markdown files. If GitHub rate-limits requests, wait and retry.
3. To persist indexes, select **Index → Commit index only**. Review branch and visibility before confirming. Expect only `.markbay/index.json` and `.markbay/search-index.json`. Readers can see properties and search terms.
4. Reopen the branch. Test search, tags, `[[`, and moving a note with exclusive and shared attachments. Inspect the preview. You can discard the test changes.
5. Rebuild a stale or damaged index and commit it again if desired. Version 1.0 ignores these hidden files. A later upgrade rechecks the files.

6. Open **Sources → PowerPoint** with a sample local PPTX. Insert one slide. Confirm that **Changes** lists only the draft and its extracted images. Discard the test.

7. Leave a clean tab open for over 15 minutes. Confirm the workspace stays open. Add a draft and choose **End session → Keep editing**. Verify the tab still has the draft and the title shows **●**.

8. Open the [diagram and equation sample](USER-GUIDE.md#diagrams-and-equations) and switch modes without editing. Confirm no new change or attachment appears. Both engines come from the signed-in Worker. Run `npm run dry-run` to check the compressed size after build changes.

## First-run checks

| Action | Expected result |
| --- | --- |
| Visit the site in a private window | Only the sign-in page is visible. Another account cannot enter the workspace. |
| Switch language on the sign-in page and again from the workspace menu | Labels change. Filenames, text and drafts stay intact. |
| Choose the authorized test repository and branch | The picker shows granted repositories. Protected branches are read-only. |
| Create a note with H1 and H2, then insert a line between them | Both headings survive switching editor modes. Inspect the diff under **Changes**. |
| Select Original and paste a small PNG | The file tree shows `assets/NoteYYYYMMDD-HHmmss.png`. The note and file are pending together. GitHub is unchanged. |
| Try changing branches and choose **Keep drafts and go back** | The branch and draft stay intact. |
| Check the target branch, enter a message and confirm the push | One commit contains the note and image. The changes count returns to zero and the image loads after reopening. |
| Choose **Sign out of Markbay** | The login page returns. Your separate GitHub session may still be active. |

If the clipboard is restricted, use the image picker. Keep the tab open while you have unsaved drafts.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Build fails or `dist/markbay.js` is missing | Review build logs, project root, Node version and `npm test`. For manual installation use the prebuilt root file. |
| Setup page persists | Verify all five production runtime values, origin format, numeric owner ID and session secret length. |
| 403, missing callback or failed login | Match the actual hostname, `APP_ORIGIN` and exact redirect URI. Verify that Client ID and secret belong to the same app. Restart login from the homepage. |
| Repository missing | Check the personal owner, installation selection, Contents grant, default branch, initial commit and `DEFAULT_REPO`. Try the picker. |
| Read-only | Check Contents, approval of updated permissions, push rights, archived state and branch protection. Refresh within Markbay or sign in again. |
| Session expires with drafts | Keep the original tab open. Use **Sign in again in a new tab**, then **Refresh after signing in** in the original tab and review the diff. |
| Remote changed or push result unclear | Keep the tab open. Check the latest branch commit in GitHub, then refresh inside Markbay or use **Check last commit**. Preserve a copy of conflicting text before discarding anything. |
| Batch too large or rate limited | Check [limits](../README.md#limits), reduce images, work in smaller batches or wait for the quota to reset. |

## Maintenance and rollback

- **Update** · With Workers Builds, changes to the production branch trigger a build. `keep_vars` in `wrangler.jsonc` retains dashboard variables.
- **Restore the app** · Roll back to a known good version under **Deployments** and correct the code repository before the next build. The notes repository remains unchanged.
- **Restore a note** · In the notes repository, use **History** to find the desired version. Copy the content to the current branch and make a new commit. Check image paths and moved files too. Follow the repository's PR process for protected branches.
- **Session** · The encrypted Secure, HttpOnly cookie lasts up to about eight hours. There is no idle lock. Closing a tab or ending a workspace session leaves sign-in active. Use **Sign out of Markbay** on shared devices. Rotate `SESSION_SECRET` to invalidate sessions. If you suspect exposure, revoke access or remove the installation on GitHub, rotate both secrets, redeploy and inspect the notes history.

## Official references

- Cloudflare [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- GitHub [Register a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app), [User authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app), [Installation scope](https://docs.github.com/en/rest/apps/installations)
