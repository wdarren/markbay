# Markbay

A web-based Markdown editor for GitHub repositories.

**v1.0.0 · 個人自架版**　用瀏覽器整理 GitHub 上的 Markdown 筆記。介面與 API 在同一個 Cloudflare Worker 執行，只允許指定的 GitHub 個人帳號登入。你可以把程式和筆記放在不同的私人儲存庫。

[從瀏覽器部署 Markbay](docs/DEPLOY.md) · [首次驗收](docs/DEPLOY.md#首次驗收) · [故障排除](docs/DEPLOY.md#故障排除)

## 日常使用

1. **選庫**　登入後，按左下角的儲存庫名稱，選擇 GitHub App 已獲授權的 Repo 和分支。畫面依實際權限顯示「讀寫」或「唯讀」。受保護的分支在 Markbay 中一律唯讀。
2. **編輯**　選一篇筆記按「編輯」，可切換圖文或 Markdown 原文模式。新增筆記時，檔名不會自動變成 H1。支援 YAML 屬性、表格、圖片說明、標題大綱和 H1 至 H3 分級收合。
3. **貼圖**　在內文貼上截圖、拖入圖片或按「圖片」選檔。圖檔暫存於筆記旁的 `assets/`，以筆記名稱加台北時間命名，例如 `assets/旅行手記20261225-143015.png`。同秒重名會加上序號。圖片仍需和筆記一起提交。
4. **整理**　按 `/` 搜尋檔名或路徑。可拖曳調整側欄，手機可收起側欄。從檔案選單建立、移動、改名或刪除項目。移動前建議保留「掃描所有筆記並更新連結」，再逐項核對差異。雙向連結面板可繼續掃描其餘筆記。
5. **提交**　按「變更」或 `Ctrl/Cmd + S` 檢視差異，填寫提交訊息，按「提交並推送」，核對 Repo、分支、檔名及刪除項目後再確認。整批變更會形成一個 Git commit，直接更新所選分支。沒有自動推送或自動建立 PR。

## 草稿和權限

- **未提交的筆記和圖片只存在本分頁記憶體。** 重新載入、關閉分頁或瀏覽器回收分頁都可能遺失草稿。切換儲存庫或分支時會先提醒，目標成功載入後才捨棄。瀏覽器可能略過離開警告，尤其在手機上。
- 沒有草稿時，閒置 15 分鐘會清除工作區。側欄寬度可保存在瀏覽器。登入 Cookie 與草稿分開，使用共用裝置時請按「登出 Markbay」並關閉其他分頁。
- GitHub App 的 Contents 權限適用於該安裝所選的儲存庫。站主必須另有推送權限，Repo 也必須可寫。每次提交都會重新檢查授權、儲存庫身分、可見性和分支版本。若遠端已有更新，請重新整理並檢查衝突。Markbay 不會強制推送。
- 介面僅顯示支援的檔案。**資料夾操作只處理列出的項目**，隱藏檔和不支援的附件可能留在舊位置。改名能修正常見 Markdown 與 Wiki 連結，請另外核對外掛語法、重名和未解析的目標。

## 目前範圍

| 項目 | v1.0 行為 |
| --- | --- |
| 儲存庫 | 個人帳號擁有且已授權的 Repo。需要初始提交和現有分支。最多檢索 2,000 個 Repo |
| 筆記 | UTF-8 的 `.md`。開啟上限 2,500,000 bytes，提交每篇上限 1,200,000 個 UTF-16 單位。複雜 Markdown 建議在原文模式修改 |
| 圖片 | PNG、JPEG、WebP、GIF。建議每張 6 MB 以內。僅載入庫內圖片 |
| 其他附件 | PDF、Word、Excel、PowerPoint 類檔案可從清單前往 GitHub。未提供任意檔案上傳、Git LFS 內容編輯或外掛執行 |
| 批次 | 每次最多 60 項變更、35 張新圖，圖檔合計最多 7,400,000 bytes，編碼後請求最多 9,900,000 bytes。較大的整理工作請分批進行 |
| 檔案清單 | Git tree 超過 40,000 項或 GitHub 回傳不完整時停止載入。空資料夾以 `.gitkeep` 追蹤 |

## 維護與測試

程式入口為 `worker/index.js`，登入、GitHub API、選庫驗證與提交邏輯分置於 `worker/`。`reader/` 管理工作區和草稿，`editor/` 處理圖文與 Markdown，`legacy/` 保留共用編輯元件與第三方函式庫。`scripts/build.mjs` 將前後端封裝為 `dist/markbay.js`。部署不需要另建 Pages、KV、D1 或 R2。

一般使用者可直接走[網頁部署流程](docs/DEPLOY.md)。開發環境建議 Node.js 24、npm 和 Git。在儲存庫根目錄執行下列命令。

```sh
npm ci
npm test
npm run test:runtime
npm run dry-run
```

- `npm test` 建置並執行 Markdown、草稿與連結、切換保護、模擬 DOM、身分驗證和 Git 整合測試。整合測試使用暫存 Git 儲存庫，結束後清除。
- `npm run test:runtime` 在 Miniflare / workerd 執行 Worker，模擬 GitHub 回應。`npm run dry-run` 進行 Wrangler 打包預檢。兩者都不會寫入正式筆記庫。
- 自動測試無法代替正式網域的 OAuth 回呼、真實裝置的剪貼簿與實際推送驗收。首次部署請先在測試分支確認。

第三方授權見 [Marked](legacy/vendor/marked-LICENSE.txt) 及 [js-yaml 檔頭](legacy/vendor/js-yaml.js)。
