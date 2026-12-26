# Markbay changelog · 更新紀錄

[English README](README.md) · [繁體中文首頁](README.zh-TW.md) · [GitHub Releases](https://github.com/wdarren/markbay/releases)

## 1.6.0 · Integration preview · 整合試用版

This preview combines three milestones. These entries do not indicate separate GitHub releases.
本版一次整合三個開發階段，尚未個別發行。

- **1.6 · PDF** — Read repository, local and CORS-enabled web PDFs. Cite a page, quote selected text or crop a page into assets. Local files are temporary unless explicitly staged. 支援庫內、本機與允許跨來源讀取的網頁 PDF，提供頁碼連結、文字摘錄、局部截圖及選擇性加入附件。
- **1.5 · YouTube** — An optional, resizable Sources panel recognizes video links and supports timestamps, seek, speed, pause on insert and local playback progress. 可收合的參考資料面板能辨識筆記影片，插入時間戳記、快轉回跳、調速、插入時暫停及記住進度。
- **1.4 · Paste and touch** — Convert clipboard HTML and tables into Markdown. Save supported images beside the note or retain their links. Adjust the layout for touch keyboards. 網頁圖文、清單及表格轉為 Markdown，圖片暫存至 assets，下載失敗保留連結。配合平板方向與鍵盤調整版面。

## [1.3.0](https://github.com/wdarren/markbay/releases/tag/v1.3.0) · 2026-12-26

### English

- Added English and Traditional Chinese across sign-in, setup, the workspace, the editor and review dialogs. Start with the browser language or select a language from the menu. Switching preserves the current draft, attachments and note content.
- Added an English sample workspace and bilingual project pages, deployment guides, user guides and offline setup instructions. The screenshots use fictional travel notes.
- Updated the application version and the self-contained Worker. Added language tests for sign-in, the editor, mobile layouts and preferences.
- Upgrade directly from v1.1.0. The same GitHub App permissions and five required Worker settings apply. No note conversion or data migration is required.

### 繁體中文

- 登入頁、設定提示、工作區、編輯器及變更確認視窗支援英文與繁體中文。預設跟隨瀏覽器語言，也可手動切換，保留目前草稿、附件及筆記原文。
- 增加英文範例工作區。專案首頁、部署指南、使用手冊和離線安裝指引都提供中英文版本。截圖使用虛構的旅行筆記。
- 更新版本識別與單檔 Worker，加入登入頁、編輯器、手機版面及語言偏好的測試。
- 可從 v1.1.0 直接升級，沿用原有 GitHub App 權限與五個必要的 Worker 設定，無須轉換筆記或遷移資料。

## [1.1.0](https://github.com/wdarren/markbay/releases/tag/v1.1.0) · 2026-12-26

- Introduced incremental indexes, full-text search, tags and YAML filters, link suggestions, backlinks, unlinked mentions, link repair and move previews with exclusive attachments. Added Markdown typing shortcuts and editing fixes.
- 加入增量索引、全文搜尋、標籤與 YAML 篩選、連結建議、反向連結、未連結提及、連結修復與搬移預覽。支援搬移專屬附件，加入 Markdown 輸入捷徑與編輯修正。詳見 [v1.1 驗收清單](docs/V1.1.md)。

## 1.0.0 · Initial self-hosted version · 首個自架版本

- Single-owner GitHub sign-in on Cloudflare Workers, repository and branch selection, visual and Markdown editing, image attachments, change review and Git commits.
- 在 Cloudflare Workers 上提供單一站主 GitHub 登入、儲存庫與分支切換、圖文及 Markdown 編輯、圖片附件、變更檢查與 Git 提交。
