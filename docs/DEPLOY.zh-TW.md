# Markbay v1.9.0 部署指南

[English](DEPLOY.md) · 繁體中文　|　[首頁](../README.zh-TW.md) · [使用手冊](USER-GUIDE.zh-TW.md) · [更新紀錄](../CHANGELOG.md)

第一次部署從第 1 步選一種方式，再完成共用的第 2 到 4 步。已有站台請直接看[版本升級](#版本升級)。

用 GitHub 與 Cloudflare 的網頁後台即可完成。電腦上不需要安裝 Git、Node.js、Wrangler 或 Obsidian。請用自己的 GitHub 個人帳號操作。

## 先分清楚兩個授權

| 授權給誰 | 只選哪些 Repo | 用途 |
| --- | --- | --- |
| Cloudflare 的 GitHub 整合 | 存放本程式的 `markbay` | 從程式碼建置與部署 Worker |
| 下方自己註冊的 GitHub App | 要開啟的筆記庫 | 登入、讀取檔案、把確認過的變更提交到筆記庫 |

兩者獨立設定。在其他服務授權 GitHub，並不會自動完成這兩項設定。筆記庫可維持 private。建議先挑一個私人測試庫，或在既有筆記庫的 GitHub 分支選單建立 `markbay-test`。空庫請先建立 README，讓它有第一個 commit。

## 1. 選擇部署方式

### A. 使用單檔，日後手動更新

1. 在要部署的 GitHub 分支選 **Code → Download ZIP**，解壓後開啟 [START-HERE.html](../START-HERE.html)。這種方式只需下方的私人 GitHub App 授權。
2. 前往 [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages)，選 **Create application**，建立一個 Hello World Worker。取名為 `markbay`，按 **Deploy**。
3. 用文字編輯器開啟解壓後根目錄的 [worker.js](../worker.js)，複製全文。到新 Worker 的 **Edit code**，取代範例後按 **Deploy**。請勿貼入 `worker/` 內的個別模組。
4. 看到「完成部署設定」後直接到第 2 步。

### B. 使用 Workers Builds，推送程式後自動部署

先將完整專案 fork 到自己的 GitHub 帳號，或把專案內容放在自己的程式庫根目錄。請限制程式庫與建置設定的寫入權限。

1. 開啟 [Cloudflare Dashboard](https://dash.cloudflare.com/)，進入 **Workers & Pages**，建立應用程式，選擇 **Worker** 的 GitHub 匯入流程。若已有同名 Worker，先確認是要接續的專案，再從其 **Settings → Builds** 連接儲存庫。
2. 依畫面授權 Cloudflare 讀取程式庫，選 `markbay`。在設定頁核對下表。
3. 按 **Deploy**。等建置和部署都顯示成功。若網站此時顯示「完成部署設定」及 HTTP 503，代表程式已經啟動，尚未填完站主和登入設定。

| 欄位 | 填入值 |
| --- | --- |
| Worker 名稱 | `markbay`，與 `wrangler.jsonc` 的 `name` 一致 |
| Production branch | `main` |
| Root directory | 保留預設的儲存庫根目錄 |
| Build command | `npm test`，含建置及離線測試 |
| Deploy command | `npx wrangler deploy` |
| Node 版本 | 根目錄的 `.node-version` 指定 24。如已有建置變數 `NODE_VERSION`，也設為 `24` |
| 其他分支 | 個人版建議關閉非正式分支的自動建置及預覽 |

保留預設的相依套件安裝流程。程式打包後的進入點是 `dist/markbay.js`，前端資源已包含在 Worker 內。無須在 GitHub 設定部署用 Token，也不需設定 Pages 輸出目錄。

## 2. 決定唯一登入網址

從 Worker 的 **Domains** 或 **Settings → Domains & Routes** 選定一個 HTTPS 網址。

- 快速測試可直接採用畫面列出的 `https://markbay.你的子網域.workers.dev`。請複製實際網址。
- 自訂網域可選 **Add Domain** 或 **Add → Custom Domain**，輸入已由 Cloudflare 管理、尚未用於其他服務的子網域，例如 `notes.example.org`。確認網域和憑證就緒後再繼續。不要覆蓋原有網站的 DNS 記錄。

以下範例請全部換成你選定的站址。`APP_ORIGIN` 只包含協定和主機名稱，末尾不加斜線。

| 用途 | 範例 |
| --- | --- |
| 首頁、`APP_ORIGIN` | `https://notes.example.org` |
| GitHub App 的 Callback URL | `https://notes.example.org/auth/callback` |

Markbay 只接受設定的來源。若選自訂網域，另一個 `workers.dev` 位址回覆 403 屬預期行為。日後換網址時，請同步修改 GitHub App 的首頁、回呼及 Worker 的 `APP_ORIGIN`，再重新登入。

## 3. 在 GitHub 建立私人 GitHub App

1. 開啟 [New GitHub App](https://github.com/settings/apps/new)，使用個人帳號建立。可從 **Settings → Developer settings → GitHub Apps** 找到它。選擇尚未被使用的簡短名稱，例如 `Markbay-你的帳號`。
2. 填入上表的 **Homepage URL** 和 **Redirect URI（Callback URL）**。關閉 **Allow wildcard matching**。保留使用者權杖到期設定。保持 **Request user authorization (OAuth) during installation** 和 **Device Flow** 未勾選，Setup URL 留白。使用者會從 Markbay 首頁開始登入。
3. 在 **Webhook** 取消勾選 **Active**，不用設定 Webhook URL 或訂閱事件。
4. 在 **Repository permissions** 把 **Contents** 設為 **Read and write**。若只想閱讀，設為 **Read-only**。保留自動提供的 **Metadata → Read-only**，其餘權限不開。這個權限會套用到 App 安裝範圍內所有選取的 Repo。
5. 在安裝範圍選 **Only on this account**，按 **Create GitHub App**。
6. 在 App 的 **General** 複製 **Client ID**。它與 App ID、Installation ID 是三個不同值。按 **Generate a new client secret**，將顯示的值存進密碼管理器。此版本不需要 GitHub App 私鑰或個人存取權杖。
7. 在這個 App 左側選 **Install App → Install**，選自己的個人帳號，使用 **Only select repositories** 指定筆記庫，確認安裝。日後可在 [Installed GitHub Apps](https://github.com/settings/installations) 的 **Configure** 增減範圍。提高 App 權限後若 GitHub 要求核准更新，也要完成核准。

## 4. 填入 Worker 執行階段設定

進入 **Workers & Pages → markbay → Settings → Variables and Secrets**。使用 **Add** 新增下列值。這些是執行中的 Worker 要讀取的設定，請勿填入 Builds 的建置變數。密鑰不要貼進聊天、GitHub 或 `wrangler.jsonc`。

| 名稱 | 類型 | 設定方式 |
| --- | --- | --- |
| `APP_ORIGIN` | Text | 第 2 步的完整 HTTPS 首頁網址，末尾無 `/` |
| `GITHUB_OWNER_ID` | Text | 個人帳號的數字 ID。在瀏覽器開啟 `https://api.github.com/users/YOUR_LOGIN`，把 YOUR_LOGIN 換成自己的帳號，複製最外層 `id` 的十進位數字。使用純文字欄位 |
| `GITHUB_CLIENT_ID` | Text | 第 3 步取得的 Client ID |
| `GITHUB_CLIENT_SECRET` | Secret | 第 3 步產生的 Client secret |
| `SESSION_SECRET` | Secret | 用密碼管理器獨立產生至少 32 字元的高隨機字串，建議 64 字元。勿與前一項共用 |
| `DEFAULT_REPO` | Text，可省略 | `帳號/筆記庫名稱`，不要加網址、分支或 `.git`。省略時會自動選取清單第一個可用的庫 |

按 **Deploy** 或依介面儲存並部署。重新開啟正式網址，應看到「使用 GitHub 登入」。登入後會先讀取預設庫的預設分支，沒有自動寫入。從左下角選到測試分支後再修改。

## 版本升級

從 v1.0 至 v1.8.1 升級到 v1.9.0 前，請先提交所有需要保留的草稿，記下現有 Worker 版本。等候審核的程式可用獨立的測試 Worker、專用 GitHub App 與測試筆記庫驗收，避免共用正式密鑰。

保留原本的 GitHub App、回呼網址和五個 Worker 設定。使用 Workers Builds 時，將審查通過的程式碼合併到設定的正式分支。使用單檔部署時，更新根目錄的 `worker.js`。不需要 D1、KV、資料遷移或新的 GitHub 權限。

確認側欄版本為 v1.9.0，測試「⋯ → Language · 語言」切換英文、繁體中文及自動偵測。建議在私人測試庫完成以下檢查，再用正式筆記庫。

1. 開啟筆記庫，觀察左側「索引」進度。首次需要讀取各篇 Markdown，遇到 GitHub 限流可暫停後重試。
2. 點「索引 → 只提交索引」，核對分支及可見範圍，再確認推送。應只建立 `.markbay/index.json` 和 `.markbay/search-index.json`。公開庫的讀者也能看到屬性與搜尋詞彙。
3. 重新開啟，確認索引可沿用。測試搜尋內文、選取標籤、輸入 `[[`，再移動一篇含專屬圖片及共用圖片的筆記。檢查預覽、變更清單和圖片是否正確，也可直接「捨棄全部」。
4. 在「參考資料 → PowerPoint」開啟一份本機測試簡報，插入一頁。確認「變更」只列出筆記與摘錄的圖片，再捨棄測試變更。
5. 若索引過期或損壞，可按「重建索引」後重新提交。降回 v1.0 時既有索引可留在庫中，舊版會略過隱藏檔。升級後第一次開啟會重新比對檔案。

6. 保持沒有草稿的分頁閒置超過 15 分鐘，確認仍可閱讀。新增草稿，選「結束工作階段 → 繼續編輯」，確認內容仍在且分頁標題有 ●。

7. 用[圖表與公式範例](USER-GUIDE.zh-TW.md#圖表與公式)測試兩種引擎，確認只切換模式不會新增變更或附件。兩個引擎都由登入後的 Worker 提供。調整建置內容後，可用 `npm run dry-run` 確認壓縮大小。

## 首次驗收

| 操作 | 預期結果 |
| --- | --- |
| 用無痕視窗開啟正式網址 | 未登入時只有登入頁，沒有私人檔名或內容。其他帳號即使完成 GitHub 登入也無法進入 |
| 在登入頁選擇 English，登入後用選單切回繁體中文 | 文字隨介面切換，筆記內容、檔名與草稿維持原樣 |
| 站主登入，在左下角選擇測試庫或 `markbay-test` | 可選擇已授權的庫、分支。權限不足或受保護的分支不開放編輯 |
| 新增測試筆記，自行輸入一個 H1、一個 H2，在兩者中間插入一行 | 切換圖文和 Markdown 後兩個標題都保留。按「變更」核對差異 |
| 選擇「保留原圖」，貼上一張小 PNG | 檔案樹出現 `assets/筆記名稱YYYYMMDD-HHmmss.png`。「變更」中同時列出筆記和圖片。此時 GitHub 尚未改變 |
| 嘗試切換分支，再選「保留並返回」 | 原分支與草稿都保留 |
| 核對目標為測試分支，填寫提交訊息並完成兩次確認 | GitHub 該分支新增一個 commit，含 Markdown 和圖片。重新開啟後圖文可讀，變更數回到 0 |
| 點工作區選單的「登出 Markbay」 | 回到登入頁。這不會把整個瀏覽器的 GitHub 帳號登出 |

若電腦禁止剪貼簿操作，使用工具列「圖片」選檔。未提交資料只在目前分頁，請勿用瀏覽器重新載入或關頁測試有價值的草稿。

## 故障排除

| 現象 | 處理 |
| --- | --- |
| 建置失敗或找不到 `dist/markbay.js` | 檢查 Workers Builds 記錄、程式庫根目錄、Node 版本及 `npm test`。使用單檔部署可直接複製已建好的根目錄 `worker.js` |
| 顯示「完成部署設定」 | 確認五個必要欄位已在 Worker 的正式執行環境生效。檢查網址格式、數字 ID 和 Session 密鑰長度 |
| 403 或登入回呼失敗 | 核對實際開啟的網域、`APP_ORIGIN` 及 GitHub Callback URL。檢查 Client ID 和 Secret 是否屬於同一個 App。從首頁重新發起登入 |
| 登入成功但找不到庫 | 確認 App 安裝在站主個人帳號、已選到該庫且有 Contents 權限。核對 `DEFAULT_REPO`、預設分支及初始提交。可按「選擇儲存庫」改選 |
| 只能閱讀 | 核對 App 的 Contents、安裝核准狀態、帳號推送權限、Repo 是否封存及分支保護。更新權限後用 Markbay 的重新整理按鈕，必要時重新登入 |
| 有草稿時登入過期 | 保留原分頁，按「在新分頁重新登入」。完成後回原分頁按「登入後重新整理」並重新核對差異 |
| 遠端版本改變或推送結果不明 | 保持頁面開著，先到 GitHub 查看該分支最新提交，再用 Markbay 的重新整理或「確認上次提交結果」。有衝突時先保留筆記副本再處理，避免重複提交 |
| 批次太大或讀取達到限額 | 參考 [使用上限](../README.zh-TW.md#目前範圍)，縮小圖片、逐批整理或等候限額恢復。請先保存重要文字再捨棄任何變更 |

## 維護與回復

- **更新程式**　啟用 Workers Builds 自動部署後，程式庫 `main` 的新提交會觸發建置。請限制程式庫寫入權限。`wrangler.jsonc` 設定 `keep_vars`，讓後續部署保留後台填寫的變數。
- **回復程式**　到 Worker 的 **Deployments** 找到可用的舊版本並回復，再修正程式庫，避免下次建置又帶入問題。此動作不會回復筆記。
- **回復筆記**　若錯改單篇，在筆記庫的 GitHub **History** 選正確版本，複製原文到目前分支並另做一次提交。圖檔或資料夾也有異動時，請一併核對路徑。正式分支有保護規則時走該庫的 PR 流程。
- **登出與密鑰**　工作階段採加密的 Secure、HttpOnly Cookie，最長約 8 小時。工作區無閒置鎖定。結束工作階段或關閉分頁仍會保留登入狀態，共用裝置請選「登出 Markbay」。更換 `SESSION_SECRET` 會使既有工作階段失效。若懷疑外洩，在 GitHub 撤銷授權或移除安裝，輪替 Client secret 及 Session 密鑰，重新部署並檢查筆記庫的提交紀錄。

## 官方參考

- Cloudflare [Workers Builds 設定](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[自訂網域](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)、[Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- GitHub [建立 GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)、[使用者授權流程](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)、[安裝範圍 API](https://docs.github.com/en/rest/apps/installations)
