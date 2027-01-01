# Markbay v1.9.0 整合試用版

這個版本包含 1.4 網頁貼上、1.5 YouTube、1.6 PDF、1.7 本機 PowerPoint 、1.8 附件管理、多分頁與雙筆記，以及 1.9 圖表、公式、註腳、螢光標記、連結預覽、前後導覽與筆記模板。使用虛構的範例筆記，不必登入 GitHub。試用時的修改只留在當前分頁，請勿在試用版保存重要資料。

## 如何試用

1. 解壓縮後，在專案目錄使用 Node.js 24 執行 `node scripts/preview.mjs`。這個指令直接讀取已建置的 `worker.js`，無須先安裝 npm 套件。
2. 在同一台電腦開啟 [本機試用站](http://127.0.0.1:4173/)，會直接開啟一篇範例筆記。Ctrl+C 可以關閉本機伺服器。
3. 選取一段含有圖片、粗體、清單和表格的網頁，貼在筆記下方。檢查 Markdown 原文、圖片附件與「變更」清單。若網站禁止下載圖片，確認是否保留原圖連結。
4. 選取「參考資料」，貼上允許嵌入播放的 YouTube 網址，播放後插入時間戳記。點選筆記裡的時間戳記，查看能否跳回該段。
5. 切換到 PDF，選一份本機 PDF。試著翻頁、反白後按「摘錄文字」，再按「框選截圖」並拖曳。若需要帶連結的頁碼，先按「加入附件」再引用。
6. 在 PowerPoint 拖入一份本機測試簡報，試用「插入本頁內容」或「整份轉換 → 建立新筆記」。核對相對圖片連結及原始頁碼。
7. 按「＋」切換筆記，再按「雙筆記」對照編輯。從「⋯ → 附件管理」檢查貼上圖片的路徑和引用筆記。關閉其中一篇後，確認草稿仍在「變更」。
8. 點「新增筆記」，將「模板資料夾」設為「模板」，選取「外拍紀錄.md」並取新檔名。點流程圖或公式編輯原文，選取文字套用螢光標記。切到閱讀模式，點註腳再返回，長按或懸停在「行前清單」上，開啟後試用上一頁與下一頁。
9. 單獨開啟 HTML 試用檔可以測試大部分編輯與 PDF 操作，部分 PDF 字型對照需要網頁版。YouTube 可能拒絕沒有網站來源的本機檔案，請優先用以上本機試用站測試。

試用版沒有 Git 歷史，可試用格式整理與復原、Ctrl／Shift 多選與附件全選。孤兒圖片的歷史查找需在已登入的測試筆記庫驗證。

## 測試範圍

- 使用隔離的 Git 儲存庫測試筆記、圖片與 PDF 提交，使用模擬 GitHub 回應測試 Cloudflare workerd。沒有讀寫真實私人筆記。
- Chromium 測試涵蓋剪貼簿轉換、下載失敗、標準 Markdown 連結、真實 PDF 渲染、摘錄、框選、頁碼回跳、切換語言與草稿保留。模擬 YouTube 播放器訊息及兩種 iPad mini 視窗和鍵盤高度。
- 尚待驗證實機 Safari、注音鍵盤、YouTube 網站播放與登入後的正式環境。
- 此版本以 wdarren/markbay 的 `9210fa7f32fca9f7cbf5e8fc9c6f8fefc9fd60a4` 為基礎。原始碼目錄包含單檔 Worker、建置腳本、自動測試與雙語文件。試用伺服器僅供本機範例操作。正式登入與 GitHub 提交需依部署指南設定。

## English

Run `node scripts/preview.mjs` with Node.js 24 from this folder. Open [the local preview](http://127.0.0.1:4173/) on the same computer. Only the included sample notes are available. Drafts are lost on reload. Open **Sources → PowerPoint** and drop one local test PPTX to try extracting a slide or creating a note. Use **New note → Template folder → Templates**, choose **Field notes.md**, then try editing the diagram and math. Switch to reading to follow the footnote, preview the packing list and test Back and Forward. Use the HTTP preview for embedded videos. The separate HTML file has no hosted origin and omits the optional PDF character maps.

Run `npm ci` and `npm test` for development. The browser suite also requires Playwright Core and a Chromium executable specified by `CHROME_PATH`. Run `npm run test:browser` and `npm run test:runtime`. Run `node scripts/offline.mjs` after building to regenerate the single-file preview. See the bilingual user guide and deployment guide for details.
