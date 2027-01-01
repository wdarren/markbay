<p align="center">
  <img src="reader/mark.webp" width="84" alt="">
</p>

<h1 align="center">Markbay</h1>

<p align="center">
  <strong>在瀏覽器寫 Markdown、貼上截圖，把圖文一起提交到 GitHub。</strong>
</p>

<p align="center">
  <a href="README.md" lang="en">English</a> · 繁體中文<br>
  <a href="docs/DEPLOY.zh-TW.md">部署指南</a> ·
  <a href="docs/USER-GUIDE.zh-TW.md">使用手冊</a> ·
  <a href="CHANGELOG.md">更新紀錄</a> ·
  <a href="https://github.com/wdarren/markbay/archive/refs/heads/main.zip">下載 main 分支 ZIP</a>
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="Version 1.9.0" src="https://img.shields.io/badge/version-1.9.0-333333"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-555555"></a>
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-333333">
</p>

Markbay 適合把筆記放在 GitHub、偶爾需要換一台電腦或用手機編輯的人。部署一次，之後用瀏覽器登入就能繼續寫。筆記仍是普通的 `.md` 檔，圖片保留在儲存庫裡，在本機同步後也能用 Obsidian 開啟。

**每個站台只供一位站主使用。** 每位使用者用自己的 Cloudflare Worker 和 GitHub App 建立獨立站台。只有設定的 GitHub 帳號可以登入。程式碼與私人筆記可放在不同的儲存庫。

**v1.9.0 更新**　在筆記裡[查看及編輯 Mermaid 圖表和 MathJax 公式](docs/USER-GUIDE.zh-TW.md#圖表與公式)，使用註腳與 `==螢光標記==`。開啟前可[預覽連結章節](docs/USER-GUIDE.zh-TW.md#連結預覽與瀏覽紀錄)，用上一頁、下一頁往返，也可以[從筆記模板建立草稿](docs/USER-GUIDE.zh-TW.md#筆記模板)。

![繁體中文編輯器中的虛構星砂島遊記、行程表與行前清單](docs/images/editor-zh-TW.png)

## 快速開始

準備 GitHub 個人帳號、Cloudflare 帳號和已有初始提交的筆記庫。新建筆記庫時可以勾選「Add a README」。以下兩種方式都能在網頁後台完成，不需要在電腦安裝 Git 或 Node.js。

| 你想怎麼使用 | 建議方式 | 日後更新 |
| --- | --- | --- |
| 先架好自己的筆記站 | 下載 ZIP，解壓後用瀏覽器開啟 `START-HERE.html` | 手動換上新版 `worker.js` |
| 修改程式，讓 Cloudflare 自動部署 | 把專案放到自己的 GitHub 儲存庫，依照 [Workers Builds 部署指南](docs/DEPLOY.zh-TW.md) 設定 | 推送至設定的正式分支後重新建置 |

### 用單一檔案部署

1. 在要下載的分支選 **Code → Download ZIP**。解壓後開啟 [START-HERE.html](START-HERE.html)。GitHub 檔案頁會顯示 HTML 原始碼，下載後開啟才能看到排版完整的指南。
2. 到 [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) 建立新的 Worker。按 **Edit code**，用根目錄 [worker.js](worker.js) 的完整內容取代範例並部署。這個檔案已包含編輯器、介面和 API。
3. 記下站台的 HTTPS 網址，建立自己的 [GitHub App](https://github.com/settings/apps/new)。Callback URL 是站台網址加上 `/auth/callback`。安裝時選 **Only select repositories**，只授權要使用的筆記庫。
4. 在 Worker 的 **Settings → Variables and Secrets** 填入指南中的五個必要欄位並部署。回到站台，按「使用 GitHub 登入」，依照[首次驗收清單](docs/DEPLOY.zh-TW.md#首次驗收)測試讀取和提交。

> [!TIP]
> 第一次看到「完成部署設定」代表 Worker 已經啟動，還需要填入登入設定。`DEFAULT_REPO` 是選填欄位。若省略，Markbay 會先開啟第一個可用的庫，可從左下角切換儲存庫及分支。

## 從一張截圖到一次提交

在 `旅行/山林攝影筆記.md` 貼上截圖，Markbay 會把圖片暫存在筆記旁的 `assets/`，並插入 Markdown 相對連結。需要替代文字時可在方括號內填寫。

```markdown
![清晨的稜線](assets/山林攝影筆記20261225-061530.webp)
```

移除新圖片的最後一個引用後，Markbay 會把它排除於待提交清單，立即釋放額度。復原引用時會一併恢復圖片。其他筆記仍在使用的圖片會保留，已提交至 GitHub 的圖檔也不會自動刪除。

檔名由筆記名稱和台北時間組成，同一秒貼入多張圖會加上序號。按 **變更**、`Ctrl+S` 或 `⌘S` 就能檢查筆記差異及新圖檔。核對目標分支、填入提交訊息並確認後，Markbay 才會把整批變更寫入一個 Git commit。

> [!IMPORTANT]
> **確認前，草稿只存在目前分頁的記憶體。** 快捷鍵會開啟變更清單。按下確認後，即使最後提交失敗，GitHub 也可能已收到部分附件。請確認提交成功後再關頁，尤其是手機瀏覽器可能直接回收分頁。

## 編輯與整理

| 工作 | 使用方式 |
| --- | --- |
| 寫筆記 | 切換圖文與 Markdown 原文模式。檔名獨立於 H1，可編輯 YAML 屬性、表格和標準 Markdown 圖片連結 |
| 摘錄資料 | 貼上網頁圖文，插入 YouTube 時間戳記、PDF 引文，或擷取投影片文字、表格、圖片、講者備忘稿及局部截圖 |
| 閱讀長文 | 使用大綱跳至段落，依 H1、H2 或 H3 收合標題。拖曳調整側欄寬度，手機上可收起側欄 |
| 找筆記 | 按 `/` 搜尋檔名、內文、標籤或屬性。例 `tag:旅行 path:草稿 [status:ongoing]`。輸入 `[[` 可插入 Markdown 相對連結或 Wikilink。雙向連結面板可列出引用來源及未連結提及 |
| 整理檔案 | 多選檔案後可移動或刪除。移動前預覽連結更新，可帶走各篇筆記的專屬附件，共用附件留在原處 |
| 處理遠端更新 | 遠端版本變動時會停止推送。重新整理後檢查衝突，必要時將草稿保留為另一篇筆記 |

## 權限與資料

- **登入**　`GITHUB_OWNER_ID` 指定唯一可登入的個人帳號。每位自架者都要使用自己的數字 ID 和自己的 GitHub App。請將 `GITHUB_CLIENT_SECRET`、`SESSION_SECRET` 存為 Cloudflare Secrets，勿寫入程式碼或提交到 GitHub。
- **儲存庫**　只列出站主個人擁有、已授權的儲存庫。GitHub App 的 Contents 權限、使用者推送權限及分支保護共同決定是否可編輯。受保護的分支一律唯讀。
- **資料流向**　瀏覽器透過自架的 Worker 讀取 GitHub 檔案與提交變更。Worker 會處理權杖及傳送的內容，登入資訊保存在加密的 HttpOnly Cookie。無需另建筆記資料庫。
- **索引**　依分支比對檔案路徑與 Git blob SHA。首次開啟會在分頁建立索引。確認提交時可一起寫入 `.markbay/`，也能在「索引」單獨提交。請依筆記內容的敏感程度設定整個庫的存取權限。
- **分頁記憶體**　草稿、待提交附件、YouTube 播放秒數與 PDF 頁碼都只留在目前工作區的記憶體。關閉或重新載入分頁會失去未提交的內容。Markbay 不會在本機自動存檔或定時推送。
- **離開工作區**　切換庫或分支前若有草稿，會先提醒。按「⋯ → 結束工作階段」可清空工作區。共用裝置請選「登出 Markbay」，並關閉所有 Markbay 分頁。登入授權期限維持不變。

## 目前範圍

| 項目 | 支援範圍 |
| --- | --- |
| 筆記 | UTF-8 `.md`。開啟上限 2,500,000 bytes，提交每篇上限 1,200,000 個 UTF-16 單位。特殊外掛語法建議用原文模式編輯 |
| 圖片 | 可貼上、拖入或選取 PNG、JPEG、WebP、GIF。處理後每張上限 10 MB。預設自動壓縮，工程圖可先切換至「保留原圖」。閱讀時僅載入庫內圖片 |
| PowerPoint | 一次開啟一份未加密的本機 `.pptx`，最多 50 MB、500 頁。靜態預覽可能省略複雜圖形。原始簡報留在本機，只有插入的內容會進入待確認的變更 |
| 其他附件 | 可在參考資料閱讀 PDF。庫內 Word、Excel、PowerPoint 可前往 GitHub 查看。未提供任意檔案上傳、Git LFS 內容編輯或外掛執行 |
| 資料夾 | 空資料夾以 `.gitkeep` 追蹤。操作只涵蓋清單內的項目，隱藏檔或未支援的檔案可能留在舊路徑 |
| 批次提交 | 上限 500 項變更及兩份索引（各 9 MB 以內）。新附件至多 100 個，合計上限 50 MB，PDF 附件每份上限 6.2 MB。確認後分批傳送，最後一個請求包含文字、索引與附件憑證，上限 19,900,000 bytes |
| 規模 | 最多檢索 2,000 個儲存庫。Git tree 超過 40,000 項或 GitHub 回傳不完整時停止載入 |

## 後續規劃

考慮擴大瀏覽器測試範圍，並為首次提交設計操作導覽。這兩項仍在評估中，已完成的功能請見[更新紀錄](CHANGELOG.md)。

## 參與開發

歡迎回報問題、改善文件或提交 Pull Request。回報編輯問題時，請附上瀏覽器版本、重現步驟和一小段可公開的 Markdown 範例。請移除私人筆記、權杖與密鑰。

開發環境建議使用 Node.js 24、npm 和 Git。在專案根目錄執行下列指令。

```sh
npm ci
npm test
npm run test:runtime
npm run dry-run
```

- `npm test` 建置程式，測試 PPTX 擷取、Markdown、連結、草稿、切換保護、模擬介面和 Git 提交。Git 測試使用獨立的暫存儲存庫。
- `npm run test:runtime` 在 Miniflare / workerd 中模擬 GitHub 登入與讀取。`npm run dry-run` 驗證 Wrangler 打包，不會部署。
- `npm run test:browser` 是選用的 Chromium 測試。開發環境需另備 `playwright-core` 與 Chromium，可用 `CHROME_PATH` 指定執行檔。測試使用虛構資料，不連線至真實 GitHub。
- 建置後可用 `node tests/v190.mjs rendering inlineEditing` 單獨驗證渲染與行內編輯。其他案例有 `navigation`、`templates`、`touch`、`offlineErrors`。已安裝 Playwright WebKit 時，可設定 `MARKBAY_BROWSER=webkit` 切換引擎。WebKit 的長按測試以指標事件模擬。
- `reader/` 負責工作區，`editor/` 負責編輯器，`legacy/` 放共用元件和第三方函式庫，`worker/` 負責驗證與 GitHub API。

**更新單檔發行版**　請修改各目錄的原始碼。`npm run build` 會產生 `dist/markbay.js`，根目錄的 `worker.js` 是另附 MIT 聲明的發行檔。發布前在專案根目錄執行下列指令同步兩者。

```sh
node -e "require('node:fs').copyFileSync('dist/worker.js','worker.js')"
```

## 試用與授權

解壓縮後，在安裝 Node.js 24 的電腦執行 `node scripts/preview.mjs`，再開啟終端機顯示的本機網址。預覽使用範例筆記，重新整理即清除。Mermaid Tiny 11.17.2 支援流程圖和時序圖，未包含心智圖、架構圖及圖內 KaTeX。數學公式由 MathJax 3.2.2 處理。兩者均在瀏覽器內按需載入，可查看 [Mermaid 授權](legacy/vendor/mermaid-LICENSE.txt) 及站內 `/vendor/mathjax-LICENSE.txt`。MathJax 和 PDF.js 使用 Apache-2.0 授權。已登入的站台可從 `/vendor/pdf-LICENSE.txt` 及 `/vendor/cmaps/LICENSE.txt` 查看 PDF.js 和字元對照表授權。

Markbay 採用 [MIT License](LICENSE)。歡迎使用、修改及再發布，請保留版權及授權聲明。第三方元件各自的授權見 [Marked](legacy/vendor/marked-LICENSE.txt) 和 [js-yaml 檔頭](legacy/vendor/js-yaml.js)。

[部署與更新](docs/DEPLOY.zh-TW.md) · [使用手冊](docs/USER-GUIDE.zh-TW.md) · [故障排除](docs/DEPLOY.zh-TW.md#故障排除) · [回復版本](docs/DEPLOY.zh-TW.md#維護與回復)
