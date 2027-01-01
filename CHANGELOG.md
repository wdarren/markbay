# Markbay changelog · 更新紀錄

[English README](README.md) · [繁體中文首頁](README.zh-TW.md) · [GitHub Releases](https://github.com/wdarren/markbay/releases)

## 1.9.0 · 2027-01-01

### English

- #19 and #20 · Read Mermaid diagrams and MathJax equations, or select them in the visual editor to edit the source. Load each engine locally on first use. Invalid blocks retain their editable Markdown.
- #21 and #22 · Follow numbered and named footnotes back to the exact reference. Apply or remove `==highlights==` with the toolbar.
- #23 and #24 · Hover or long-press an internal link to preview a section of the latest draft. Back and Forward restore the position for each visit.
- #25 · Pick a vault folder of Markdown templates and start an independent draft, or keep the blank note option.
- The single-file Worker includes Mermaid Tiny and MathJax, with individually compressed PDF character maps. No additional bindings or GitHub permissions are needed.

### 繁體中文

- #19、#20　閱讀 Mermaid 圖表和 MathJax 公式，在圖文模式點選即可編輯原文。兩個引擎分別按需載入，無法預覽時保留可編輯的原始碼。
- #21、#22　數字與具名註腳可跳至文末，再回到剛才點選的引用處。工具列可套用或取消 `==螢光標記==`。
- #23、#24　滑鼠懸停或觸控長按可預覽內部連結指定的章節與最新草稿。上一頁、下一頁可還原每次離開時的位置。
- #25　可從目前筆記庫選擇 Markdown 模板資料夾，複製成獨立草稿，也可直接建立空白筆記。
- 單檔 Worker 內含 Mermaid Tiny 和 MathJax。PDF 字元對照表改為逐檔壓縮，沿用原有部署設定及 GitHub 權限。

## 1.8.1 · 2026-12-29

### English

- #12 and #17 · A denser sidebar leaves more space for files. Use **⋯ → Attachments** to select all filtered results across pages.
- #13 · Ctrl/⌘ toggles files. Shift selects a range in the tree or search results. Long-press on touchscreens. Shift-clicking a note tab or internal link still opens split view.
- #14 and #15 · Check Git history on demand for images left by deleted notes. Optionally stage exclusive images with a single or batch deletion and undo the batch together.
- #16 · Preview spacing and simple list changes in the active Markdown note. Apply to the draft or cancel, with undo available in Changes.

### 繁體中文

- #12、#17　精簡側欄，改從「⋯ → 附件管理」開啟附件清單，可跨頁全選篩選結果。
- #13　側欄及搜尋結果支援 Ctrl／⌘ 個別多選、Shift 連續選取與觸控長按。Shift 點分頁或內部連結仍可開啟雙筆記。
- #14、#15　可按需查詢 Git 歷史以辨識已刪筆記留下的孤兒圖片。刪除單篇或多篇筆記時可一併選取專屬圖片，整批操作可復原。
- #16　可預覽目前筆記的 Markdown 空行、標題及簡單清單調整，確認後才套用到草稿，可在「變更」復原。

## 1.8.0 · 2026-12-29

### English

- Inspect attachment previews, sizes and linked notes. Filter shared and unreferenced files, rename or move files, and review identical copies before merging. Undo the latest merge and its link updates together.
- Open multiple notes in one workspace. Each tab keeps its mode, caret and scroll position. Closing a note tab leaves its edits in Changes.
- View and edit two different notes side by side or stacked in portrait. Resize or swap the panes. All edits share one in-memory review and commit.

### 繁體中文

- 新增附件管理，可看縮圖、大小、引用筆記，篩選共用與未找到引用的附件，並支援改名、批次移動與刪除。合併相同內容前可預覽，最近一次合併與連結更新可一起復原。
- 新增多分頁，分別記住模式、游標與捲動位置。關閉筆記分頁後，草稿仍留在「變更」。
- 雙筆記可並排編輯、調整比例和交換位置，直向畫面改為上下排列。所有修改共用同一份記憶體草稿清單，可一起檢查後提交。

## 1.7.4 · 2026-12-29

### English

- [#8](https://github.com/wdarren/markbay/issues/8) · Open web links from the visual editor by mouse or touch without leaving the draft. Note links, YouTube timestamps and PDF links retain their in-app behavior.
- [#9](https://github.com/wdarren/markbay/issues/9) · [Select multiple files](docs/USER-GUIDE.md#moving-or-deleting-multiple-files) in folders or search results. Preview moves with link and attachment updates, check for name conflicts, or confirm deletion by path. Undo the last batch in Changes.

### 繁體中文

- [#8](https://github.com/wdarren/markbay/issues/8)　修正圖文編輯時點選網頁連結沒有反應的問題。滑鼠與觸控皆可另開分頁，保留原草稿、筆記內連、YouTube 時間戳記與 PDF 的操作方式。
- [#9](https://github.com/wdarren/markbay/issues/9)　支援從資料夾或搜尋結果[多選檔案](docs/USER-GUIDE.zh-TW.md#批次移動或刪除檔案)。移動前可預覽連結與附件更新、檢查同名衝突。刪除前可核對完整路徑，兩種操作都可在「變更」整批復原。

## 1.7.3 · 2026-12-27

### English

- **No idle timeout** · Reading, watching a video or switching tabs no longer clears the workspace after 15 minutes. The sign-in lifetime and network timeouts are unchanged.
- **Tab memory** · Drafts and staged files stay in memory. Markbay now also keeps YouTube playback positions and PDF page numbers in memory only. It ignores older saved positions.
- **Leaving safely** · A dot in the tab title flags pending work. Before ending a session or signing out, review counts by item type, keep editing, commit or confirm discard. Automatic exit requires a verified commit on the selected branch. Browser warnings may be skipped if a tab is discarded.

[Leaving the workspace](docs/USER-GUIDE.md#leaving-the-workspace)

### 繁體中文

- **取消閒置時限**　閱讀、看影片或切換分頁時，工作區不再因閒置 15 分鐘而清空。登入授權期限及網路請求逾時設定不變。
- **分頁記憶體**　保留原本的草稿與附件暫存方式。YouTube 播放秒數與 PDF 頁碼也改為只存在記憶體，不再讀取舊版儲存的位置。
- **離開前提醒**　分頁標題以 ● 標示待處理的變更。結束工作階段或登出時，先核對各類變更數量，再選擇繼續編輯、提交或二次確認捨棄。選擇提交後，必須核對 GitHub 目標分支成功才自動離開。瀏覽器回收分頁時可能無法提醒。

[離開工作區](docs/USER-GUIDE.zh-TW.md#離開工作區)

## 1.7.2 · 2026-12-27

### English

- **Attachment reads** · A failed, incomplete or stalled file read now switches to a second local reader. Each attempt has a 10-second limit. If both fail, Markbay identifies the file and keeps the drafts. Indexes reuse the GitHub attachment IDs, avoiding a second read.
- **Progress** · See the index count, current file, alternate read, upload batch and final GitHub request. Acknowledged batches advance the upload count. Index preparation, each batch and the final request have separate time limits.
- **Cancellation** · Cancel before the final request to keep drafts and stop the commit. Once sent, **Stop waiting** leaves the outcome unconfirmed. Check the branch before submitting again. No writes are retried automatically.

[Commit progress and cancellation](docs/USER-GUIDE.md#commit-progress-and-cancellation)

### 繁體中文

- **附件讀取**　讀取失敗、大小不符或逾時會自動改用第二種本機讀法，每次最多 10 秒。兩次都失敗會指出檔名並保留草稿。索引沿用 GitHub 回傳的附件識別碼，免去重複讀取。
- **提交進度**　顯示索引處理數量、目前檔案、替代讀取、傳送批次及最終提交狀態。伺服器確認收妥後才更新已傳送數量。準備索引、每批傳送及最終提交分別設有逾時上限。
- **取消與核對**　送出最終請求前可按「取消提交」並保留草稿。送出後可按「停止等待」，需先核對分支才能再次提交。系統不會自動重送。

[提交進度與取消操作](docs/USER-GUIDE.zh-TW.md#提交進度與取消操作)

## 1.7.1 · 2026-12-27

### English

- **Editing** · Remove a blank line between paragraphs with Backspace or Delete. Switching between visual and Markdown modes keeps the caret, text selection and reading position together.
- **Pictures** · Drag to the insertion line to move an image. Ctrl-drag reuses the file. Undo moves or removals. Standard Markdown links keep alt text, and existing italic lines remain independent paragraphs.
- **Drafts** · The meter and Changes show attachment usage, remaining space and excluded images. Removing the last reference excludes a new image from uploads and indexes. Undo can restore it. Shared images, committed files and explicitly attached PDFs are preserved.
- **Local optimization** · Auto WebP tries quality 90 and a 1920 px long edge for PNG and JPEG inserts and PDF or PowerPoint snapshots. Choose Original to keep fine details. Extracted original slide pictures stay unchanged.
- **Uploads** · Confirm once to send up to 100 new attachments totaling 50 MB in bounded batches. Images can be 10 MB each. Attached PDFs retain their 6.2 MB limit. One commit updates the branch after all batches succeed. An interruption can leave unreferenced files on GitHub. No additional deployment settings are required.

[Image and upload guide](docs/USER-GUIDE.md#pictures-and-attachment-usage)

### 繁體中文

- **編輯**　在圖文模式使用 Backspace 或 Delete 移除段落間的空行。切換 Markdown 時保留游標、選取範圍及閱讀位置。
- **圖片**　拖曳到指示線可移動圖片，按住 Ctrl 拖曳可複製引用，共用同一個檔案。支援復原移動及移除操作。採標準 Markdown 圖片連結，保留替代文字及原有的獨立斜體段落。
- **草稿**　底部及「變更」顯示附件用量、剩餘容量及排除圖片。新圖片移除最後一個引用後，不再計入容量、上傳或索引，復原即可取回。共用圖、既有檔案和手動加入的 PDF 會保留。
- **本機壓縮**　貼入的 PNG、JPEG 及 PDF、PowerPoint 截圖會嘗試轉為 WebP，品質 90%，長邊最多 1920 px。精細圖面可切換「保留原圖」。簡報內嵌原圖維持原檔。
- **提交**　一次確認後分批傳送，最多 100 個新附件、合計 50 MB，單張圖片 10 MB，PDF 附件仍為每份 6.2 MB。全部傳送完成才以一筆提交更新分支。傳送中斷時，GitHub 可能已收到部分未被引用的檔案。無須新增部署設定。

[圖片與附件操作](docs/USER-GUIDE.zh-TW.md#圖片與附件用量)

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
