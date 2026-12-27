# Markbay changelog · 更新紀錄

[English README](README.md) · [繁體中文首頁](README.zh-TW.md) · [GitHub Releases](https://github.com/wdarren/markbay/releases)

## 1.7.0 · 2026-12-27

### English

- **PowerPoint in Sources** · Open or drop one local PPTX. Navigate with thumbnails, slide numbers, search, zoom and fit. Inspect text, tables and speaker notes beside the editor.
- **Excerpts** · Insert text, tables, original pictures, speaker notes, a filename and slide number, or a PNG of the static preview or a selected area. Complex graphics can differ from the original.
- **Convert deck** · Insert Markdown into the current note or create a new note in the same folder. Choose headings, list levels, tables, pictures, citations and snapshots. Hidden slides and notes are off by default.
- **Drafts** · The presentation stays local. Markbay checks the note and attachment limits before staging the selected material in Changes. No new GitHub permissions or deployment settings are needed.

[PowerPoint guide](docs/USER-GUIDE.md#powerpoint)

### 繁體中文

- **PowerPoint 參考資料**　選取或拖入一份本機 PPTX，以縮圖、頁碼或搜尋切換投影片。可縮放、符合視窗，並在編輯器旁檢視文字、表格與講者備忘稿。
- **單頁摘錄**　插入文字、表格、內嵌原圖、備忘稿或檔名與頁碼，也能將預覽畫面整頁或框選區域存為 PNG。複雜圖形可能與原稿有差異。
- **整份轉換**　可插入目前筆記或在同資料夾建立新筆記。自選標題、條列階層、表格、圖片、引用和截圖。預設排除隱藏頁及講者備忘稿。
- **草稿審查**　簡報留在本機。Markbay 先檢查筆記及附件上限，再把選取的內容放入「變更」。無須增加 GitHub 權限或修改部署設定。

[PowerPoint 使用說明](docs/USER-GUIDE.zh-TW.md#powerpoint)

## 1.6.0 · 2026-12-26

### English

- **Web clips** · Paste headings, lists, links and tables as Markdown. Markbay stages supported images in `assets/` and keeps available source links when downloads fail.
- **YouTube notes** · Open a video beside the editor, insert linked timestamps and jump back to any saved moment. Adjust playback speed, skip five seconds or pause on insertion.
- **PDF notes** · Read repository, local or accessible HTTPS PDFs. Cite pages, quote selected text and save a cropped region as a PNG. Local PDFs stay on your device unless you choose **Attach** and confirm a commit.
- **iPad mini** · Sources stacks above the note in portrait and sits alongside it in landscape. The citation button moves above the keyboard when the browser reports a smaller viewport.

[User guide](docs/USER-GUIDE.md#paste-from-the-web-and-use-sources)

### 繁體中文

- **網頁圖文貼上** · 將標題、清單、連結和表格轉成 Markdown。支援的圖片會暫存到 `assets/`，下載失敗時保留可用的原圖連結。
- **YouTube 筆記** · 在「參考資料」開啟影片，插入時間戳記，點擊即可跳回該段。支援調速、前後跳 5 秒及插入時暫停。
- **PDF 筆記** · 閱讀庫內、本機或允許跨來源讀取的 HTTPS 文件，引用頁碼、摘錄文字，或框選區域存成 PNG。本機 PDF 只有在選擇「加入附件」並確認提交後才會上傳。
- **iPad mini** · 直向時參考資料置頂，橫向時與筆記左右並排。瀏覽器回報鍵盤占用的空間後，引用按鈕會移到鍵盤上方。

[繁體中文使用手冊](docs/USER-GUIDE.zh-TW.md#網頁圖文貼上與參考資料)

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
