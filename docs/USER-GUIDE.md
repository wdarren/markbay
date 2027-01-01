# Markbay v1.9.0 user guide

English · [繁體中文](USER-GUIDE.zh-TW.md)　|　[Home](../README.md) · [Deployment](DEPLOY.md) · [Changelog](../CHANGELOG.md)

This walkthrough uses a fictional trip to Star Sand Island. Start on a test branch. You will write a note, add a photo and check the result on GitHub.

[First note](#your-first-note) · [Tabs and split view](#note-tabs-and-split-view) · [Templates](#note-templates) · [Link previews](#link-previews-and-history) · [Diagrams and equations](#diagrams-and-equations) · [Footnotes and highlights](#footnotes-and-highlights) · [Attachments](#attachments) · [Editing](#editing) · [Submitting](#commit-progress-and-cancellation) · [Web clips](#web-clips) · [YouTube](#youtube) · [PDF](#pdf) · [PowerPoint](#powerpoint) · [Search](#finding-notes) · [Links](#links-and-backlinks) · [Moves](#moving-a-note-with-images) · [Multi-select](#moving-or-deleting-multiple-files) · [Leaving](#leaving-the-workspace) · [Recovery](#recovering-your-work)

![Star Sand Island in visual mode with a table, a link and a packing list](images/editor-en.png)

## Open a workspace

1. Visit your own [Markbay site](DEPLOY.md) and choose **Sign in with GitHub**. Authorize the GitHub App as the configured owner.
2. Select the repository name at bottom left. Pick an authorized notes repository and a branch. A vault here means the files on that branch. Create a test branch in GitHub first if needed.
3. Check the branch and write access. Protected branches are read-only. For missing repositories or permissions see [Troubleshooting](DEPLOY.md#troubleshooting).
4. To switch languages, use the link on the sign-in page or **⋯ → Language · 語言** in the workspace. Choose **English**, **繁體中文** or **Automatic**. Automatic uses Traditional Chinese for a Chinese browser language and English otherwise. A manual choice is remembered in a site cookie. Switching languages keeps the current draft and leaves note text unchanged.

On a phone, use the sidebar icon at top left to open files and search. Use the editor's **⋯** for more tools when space is limited. On desktop, drag the sidebar edge to resize it.

## Your first note

1. Create a folder named `Drafts` with **New folder**. Choose **New note**, enter `Island` and confirm the destination. The filename is independent of the H1. Type `#` followed by a space and then `Star Sand Island` to add a heading yourself.
2. On a new line type `The first ferry arrives at dawn.` Paste a screenshot with Ctrl+V or ⌘V, drag an image into the editor, or choose **Insert image**. Use the picker if clipboard access is blocked.
3. Check the attachment meter at the bottom. Inspect `Drafts/assets/` in **Files**. Both the image and note are pending. No separate upload is needed.
4. Choose **Changes** or press Ctrl+S / ⌘S. Expand the note to review the Markdown diff, check the image path, repository, branch and visibility.
5. Enter a commit message such as `Add island field notes and photo`. Select **Commit and push**, review the final summary and the [index option](#indexes), then choose **Confirm commit and push**. Wait for the count to return to zero. Check the latest commit on the same branch in GitHub.

> [!IMPORTANT]
> Drafts stay in this tab until you confirm. Ctrl+S opens the review. Once you confirm, GitHub may receive some files even if the branch update fails. A browser can discard a tab without delivering a warning.

## Note tabs and split view

1. Open the itinerary. Select another note in the sidebar, follow a note link or use **+** to search by path. Each note gets one tab. Switch back to resume reading or editing at the previous position. A dot marks an uncommitted draft.
2. Choose **Split view** and select the packing list, or Shift-click a tab or an internal note link. You can edit both notes with write access. Select the second title to replace that note, or use the swap button to exchange panes.
3. Drag the divider or focus it and press an arrow key. Double-click to reset. Narrow and portrait windows stack the notes. Opening **Sources** returns the second note to the tab strip.
4. Close a note tab with **×**. Its draft stays in **Changes** with all other edits. Reopen the note to continue. Commit before reloading or closing the **browser tab**. The workspace lives only in memory.

## Note templates

1. Save an ordinary Markdown file, such as `Templates/Field trip.md`, in the vault. Use **New note → Template folder** or **Index → Template folder** to choose its folder. The browser remembers this folder for the selected repository and branch. Choose **Not set** to clear it.
2. Select a **Note template** or keep **Blank note**. The list shows `.md` files directly in that folder. Check the destination folder and new name, then choose **Create**. If the name is taken, change it. Canceling creates no file.
3. Edit the new draft and review **Changes**. Markbay copies the current Markdown, including YAML, headings, lists and tables. The original stays separate. Relative paths are copied literally, so check links when the destination is in a different folder.

## Link previews and history

Hover over `[Packing](Packing.md#Camera)` or long-press `[[Packing#Camera|Gear]]`. The card reads the latest draft and starts at the requested heading. Use **Open note** to follow the link or **×** to dismiss. If several notes match, choose the correct path. External pages are never fetched for a preview.

Use **Back** and **Forward** beside the sidebar button to return to each reading or editing position. Opening another note after going back clears the forward history. Previewing alone changes neither history nor drafts. The workspace retains up to 50 previous locations. Changing repositories or branches clears the list.

## Diagrams and equations

Paste the following into Markdown mode. Switch to visual editing or reading to see the result.

````markdown
```mermaid
flowchart LR
  A[Pack] --> B[Board the ferry]
```

Ohm's law is $V = IR$. Tickets cost $20 each or $40 for two.

$$
Q = \dot{m} C_p \Delta T
$$
````

Select a diagram or equation in visual mode, edit the contents between its delimiters and confirm. For changes to fences or delimiters, use Markdown mode. A long result scrolls inside its block. If rendering fails, the source and an error appear together. You can edit the source and save the note even while a preview is unavailable.

Each engine loads from your Markbay site on first use. Rendering runs in the browser and adds no attachments. Mermaid Tiny supports flowcharts and sequence diagrams. Mind maps, architecture diagrams, embedded KaTeX, configuration directives and interactive actions are unsupported. MathJax uses base TeX and AMS. Use a single pair of dollar signs without inner edge spaces for inline math, `$$` on its own lines for display math and `\$` for a literal dollar sign. Code spans and fences keep their text.

## Footnotes and highlights

```markdown
Check the ==last ferry==[^schedule]. Allow ten minutes[^1].
Use the same timetable on the return trip[^schedule].

[^1]: Walk from the station.
[^schedule]: Weekday timetable
    Check holiday departures separately.
```

In reading mode, select a superscript number to reach its footnote. Use **↩** to return to the specific reference you followed. Unresolved references remain visible. In visual mode the identifiers and definitions stay in place. Indent continuation lines by four spaces or a tab.

Select text in one paragraph and choose **Highlight** (the underlined A, under **⋯** on narrow screens). Use it again inside the highlight to remove it. In Markdown mode type `==text==`. Leave spaces outside the markers.

## Attachments

Choose **⋯ → Attachments**. Search by path, sort by size or filter for shared files, duplicates and missing or ambiguous references. Expand a path to open the notes that link to it. Click a thumbnail to zoom. Read-only access permits inspection only.

- **Select all results** selects the current search and filter across all pages. It replaces any selection outside those results. Uncheck individual files or choose **Clear**. Check the final paths before deleting.
- Select one or more files to move or delete, or use **Rename** on a row. Check the full list before applying. Selections persist across filters and pages.
- For identical files, choose **Merge**, select the copy to keep and check each removal and affected note. **Apply to draft** updates supported Markdown and wiki links. Resolve ambiguous names before merging.
- In **Changes**, inspect the diffs and pending deletions. Undo the latest merge here before committing. Undo stops if an affected note has since changed.
- **No known links** means the current index found no recognized references. Check HTML, plugins and links from outside the vault before deleting anything. Markbay never deletes these files automatically.

### Checking orphan images

Choose **Orphan images** to check the selected branch’s Git history for deleted Markdown notes. Expand a result to see the original note path. A match requires an image under `assets/`, the same file path and Git blob in the old snapshot, a resolved link in the deleted note and no known current or ambiguous link, including drafts. Standalone documents stay out of this list.

History is checked on demand in batches along the first parent, starting at the loaded revision. Choose **Check earlier commits** to go further. Each batch examines up to eight commits and returns at most one historical file catalog. Large diffs, unsupported files and inaccessible revisions can leave gaps. **Images to check** includes unconfirmed results. An empty orphan list does not prove the entire history is clear. Check HTML, plugin and external links yourself. Scanning never deletes files.

## Format Markdown

Choose **⋯ → Format Markdown** on the active note. In split view, swap sides first to format the other note. Review the changes to blank lines, headings and simple lists. Markbay keeps front matter, hard breaks, code, tables and links, and skips changes that alter the rendered structure. **Cancel** leaves both drafts untouched. Choose **Apply to draft**, then **Changes → Undo Markdown formatting** to restore the previous text before making further edits or committing.

## Editing

Choose **Edit** on a note. Switch between visual editing and Markdown source with the `</>` button. Use **Read** to leave editing. Switching views does not push changes.

| Task | In visual mode |
| --- | --- |
| Headings | Start a line with one to six `#` characters and a space. Fold one heading with its arrow or use the fold menu to collapse H1, H2 or H3 sections. Use the outline in reading mode to jump. |
| Lists and quotes | Type `-`, `*`, `1.` or `>` and a space. Enter continues a list. Enter again on an empty item ends it. Tab and Shift+Tab change nesting. |
| Tasks | Type `- [ ] ` or `- [x] ` including the last space. Click the checkbox to toggle it. |
| Table | Choose **Insert table**, set columns and data rows. Markbay adds a header. Click a cell to add or delete a row or column. Tab moves across, Enter moves down and Shift reverses direction. Paste a tab-separated spreadsheet range into a cell. |
| Properties | Open **Properties** to edit simple YAML fields. Use Markdown mode for nested structures and special syntax. |
| Images | Paste PNG, JPEG, WebP or GIF up to 10 MB per image after processing. Check the [combined commit limits](../README.md#limits). |

At the start of the second paragraph, press Backspace to remove a blank line. Delete at the end of the first paragraph does the same. A single line break remains. Heading margins come from the visual style. Switching modes maps the selection and scroll position to the corresponding text. Markdown delimiters and YAML have no exact visual caret and map to nearby content.

### Pictures and attachment usage

A new picture uses a relative link such as `![](assets/Island20261225-061530.webp)`. Add optional alt text between the brackets in Markdown mode. Existing italic paragraphs below pictures remain ordinary text. Filenames use the note name and Taipei time, plus a suffix when needed.

- **Move or reuse** · In visual mode, drag a picture to the blue line. Hold Ctrl while dropping to copy its reference. Both placements use the same file. Select the picture and press Delete or use its trash button to remove it. Ctrl+Z or ⌘Z undoes a move or removal in the editor.
- **Choose quality first** · Select **Auto WebP** in the bottom bar to switch to **Original** for small labels and engineering drawings. The setting affects subsequent inserts in this tab. Auto mode tries WebP quality 90 with a maximum long edge of 1920 px and never upscales. It keeps the input if conversion fails or does not save space. This covers PNG and JPEG inserts, web clips and PDF and slide captures. GIF, animated PNG, existing WebP and original images extracted from a PPTX stay in their original format.
- **Watch usage** · Click the image count and MB meter to review attachments, remaining space and excluded images. With the last reference removed, a new image no longer counts or goes into the commit or indexes. Undo can bring it back. References in other notes still count, including Markdown links and Wikilinks. Existing repository files and PDFs explicitly staged with **Attach** stay in place.
- **Confirm once** · Up to 100 new attachments can total 50 MB (50,000,000 bytes). An image can be 10 MB and a PDF attachment 6.2 MB. Check the filenames and destination before confirming. Markbay then transfers up to eight files and 10 MB per request. For more than 64 attachments, Markbay spaces out batches to avoid bursts of requests. After all batches succeed, Markbay publishes one commit with the note changes and any selected indexes. If an upload stops, keep the tab open and check the branch before retrying. A failed upload can leave unreferenced Git objects on GitHub.

### Commit progress and cancellation

Keep this tab open after **Confirm commit and push**. For example, **Reading attachment 3 of 7** identifies the current file. The uploaded count advances only when the server acknowledges a whole batch. It can stay at zero while Markbay reads all seven files.

| What you see | What to do |
| --- | --- |
| Preparing indexes | If you included indexes, the counter shows notes processed. A timeout here lets you review the changes and submit without indexes. |
| Reading an attachment | Markbay shows the path. If the read fails, returns the wrong number of bytes or takes over 10 seconds, Markbay tries a second local method once with its own 10-second limit. No action is needed. |
| Both reads failed | The message names the affected file. Choose **View changes**, check that file and its links, then retry or reattach it. Markbay keeps the draft and stops the entire commit. |
| Uploading or waiting for a batch | **Cancel commit** stops this attempt before Markbay asks GitHub to update the branch. Your drafts, attachments and message stay in this tab. A batch already in flight can leave unreferenced files on GitHub. |
| Committing to GitHub | **Stop waiting** ends the local wait. GitHub may still complete the commit. Check the target branch on GitHub, then use **Check last commit** in Markbay. If the branch changed, compare the versions before deciding what to keep. |

Index preparation, each upload batch and the final request each have a two-minute limit. A branch check after submission has a 30-second limit. Markbay never resends a write automatically. If the outcome is uncertain, it blocks another submission until the branch is checked. Use the in-app check and keep the tab open. Reloading the browser can erase pending work.

## Finding notes

Add these fields at the very start of the example note in Markdown mode, followed by the heading and text.

```markdown
---
tags: [travel, photography]
aliases: [Star Sand Island]
status: ongoing
---
# Star Sand Island

The first ferry arrives at dawn.
```

Click the sidebar search box, or press `/` outside the editor. Select a result to open the note. **Tags** and **Properties** show how many notes match each value.

| Query | Finds |
| --- | --- |
| `tag:travel path:Drafts [status:ongoing]` | Notes that meet all three conditions |
| `file:Island content:ferry` | Files whose names contain Island and whose source includes ferry |
| `heading:"Star Sand"` | A matching heading |
| `content:"first ferry"` | The phrase in the Markdown source |

An exact hit inside formatting or hidden metadata may open the note without selecting the words. If results are incomplete, check indexing progress.

## Links and backlinks

Click or tap a regular web link in the visual editor to open a new tab. Your draft stays in Markbay. To edit the label, Alt-click or Option-click it. You can also edit both the text and the URL in Markdown mode. Dragging to select text does not open a tab.

Note links open inside the vault. YouTube timestamps and supported PDF links open in Sources. Ctrl-click or ⌘-click an external URL to open it in a new tab instead.

1. Create `Packing.md` at the repository root. In either editor mode type `[[Island`. Choose the correct path with the arrow keys and Enter, or tap a result. Esc cancels. Use `[[Island|Trip notes` before choosing for a custom label.
2. Open **⋯ → Index and link settings**. New links default to relative Markdown, for example `[Trip notes](Drafts/Island.md)`. Choose Wikilinks for future insertions such as `[[Drafts/Island|Trip notes]]`. Existing links keep their format.
3. Open `Island.md` and **Links and backlinks**. The link you wrote goes from Packing to Island. The backlink on Island lists Packing as its source, with no second link written to Island.
4. Use **Find unlinked mentions** to look for the filename and YAML aliases in other notes. Review the snippet before creating each link.
5. In **Index → Broken or ambiguous links**, select the source and intended target, review the diff and apply it to the draft. Matching references with the same syntax and target in that source may change together.

## Moving a note with images

Wait for indexing to complete. Create `Travel`. In **Index and link settings** enable link updates and moving exclusive attachments. Use the file menu **Rename or move** or drag the note to its destination. Choose **Preview move** when using the menu and inspect every affected file.

Suppose you move `Drafts/Island.md` to `Travel/Island.md`. The following filenames are illustrative.

| Before | After |
| --- | --- |
| Only Island uses `Drafts/assets/pier.png` | The file moves to `Travel/assets/pier.png`. The note can still use `![](assets/pier.png)`. |
| Two notes use `Drafts/assets/ferry.png` | The file stays. Island now uses `![](../Drafts/assets/ferry.png)`. |
| Root Packing note contains `[Trip](Drafts/Island.md#route)` | The incoming link becomes `[Trip](Travel/Island.md#route)`. The label and fragment survive. |

Choose **Apply to draft**, then review **Changes**. Before further edits, **Undo last move and link updates** reverses the move while keeping earlier drafts. **Discard all** clears all pending work. Discarding only one side of a move can leave a broken reference.

The exclusive-file rule applies to supported files in the single note's adjacent `assets/` folder. Ambiguous files stay put. Name conflicts can add a suffix. Moving an entire folder moves its listed contents together. Verify hidden files, unsupported formats, HTML and plugin references yourself. The index cannot verify every heading anchor or external URL.

## Moving or deleting multiple files

1. In a writable workspace, Ctrl-click (⌘-click on Mac) to toggle individual files. Shift-click selects a range in the displayed order, including in search results. Folders and hidden rows are skipped. Press Esc to exit. On touchscreens, long-press a file or use its **⋯ → Select** menu, then tap files to toggle them.
2. **Move** · Choose **Move to…**, select a folder and choose **Preview move**. Review the paths, links and attachments, then choose **Apply to draft**. Files already in the destination stay in place. If two selected files have the same name or a file would overwrite another, choose a different destination or rename the files first.
3. **Delete** · Choose **Delete**, check the count and full paths, then choose **Mark for deletion**. Only selected files are marked. Unselected shared attachments stay in place. Links to deleted files may break. Choose **Cancel** to return to your selection.
4. Open **Changes** to review the drafts. Before editing further or starting another operation, choose **Undo last move and link updates** or **Undo last batch deletion** to restore your earlier drafts. GitHub changes only after you commit.

**Also delete exclusive images** is optional for single and batch note deletion. Check the count, sizes and paths, then uncheck images you want to keep. If only notes A and B use an image in `assets/`, it is eligible only when both are deleted together. Surviving drafts and ambiguous references protect images. With an incomplete index only the explicitly selected files are removed. The last batch and its images can be restored together in **Changes**.

For example, select A and C to move them while leaving B in its original folder. If B links to A and link updates are on, B’s revised link appears in the preview.

## Indexes

- **Index** shows progress, counts and the previous GitHub index time. Pause or retry as needed. The initial scan reads supported Markdown files. Automatic link updates may wait for a complete index.
- To reuse work, leave the index option checked at the final confirmation or choose **Commit index only**. A later session compares paths and Git blob SHAs, reuses unchanged entries and rechecks moved paths. Without a saved index, a fresh tab may need to read the notes again.
- `.markbay/index.json` includes paths, SHAs, headings, tags, properties and references. `.markbay/search-index.json` contains readable search terms. Both share the branch's visibility and Git history. Check this before committing to a public repository.
- Rebuild a damaged index from **Index**. If indexing fails, deselect the index option to commit just your work. Markbay checks candidate notes against the source for full-text searches.

## Leaving the workspace

Markbay no longer clears a workspace after an idle period. You can watch a long lesson before writing your first note or switch tabs while reading. A **●** in the tab title indicates uncommitted changes, an active submission or a commit awaiting verification.

**Before closing**, open **⋯ → End session** to clear this workspace or **⋯ → Sign out of Markbay** to also end your sign-in. When changes are pending, check the counts for notes, images, folders and other attachments. New pictures excluded from the commit are left out of the counts.

| Choice | What happens |
| --- | --- |
| **Keep editing** or Esc | Return to the current draft without sending anything. |
| **Commit and leave** or **Commit and sign out** | Review the diff, enter a commit message, choose **Commit and push**, then **Confirm commit and push**. Markbay leaves only after verifying the new commit on the selected GitHub branch. |
| **Discard and leave** or **Discard and sign out** | Confirm a second time to clear the changes in this tab. You cannot undo this. This does not cancel requests already sent to GitHub. |

If a commit fails or you cancel, the tab stays open with your drafts. If the result is uncertain, use **Check last commit** before retrying. Checking later or submitting again does not automatically sign you out. Read-only workspaces, unresolved conflicts and the offline sample offer **Review changes** instead of a commit action.

**Closing the browser tab, navigating away or reloading** can show the browser's own warning. Cancel it and return to Markbay to commit. A crash or a browser discarding a background tab can skip the warning entirely. Commit important changes as you work.

**What stays on the device** · Markbay keeps drafts, staged files, video positions and PDF page numbers in tab memory only. It does not save them to IndexedDB, localStorage or sessionStorage. Ending the session clears these positions. Earlier versions' stored positions are ignored. Sign-in cookies and interface preferences are separate. Login can still expire after about eight hours. On shared devices, sign out of Markbay, close its other tabs and sign out of GitHub separately.

## Recovering your work

| Situation | Action |
| --- | --- |
| You selected a different branch with drafts | Choose **Keep drafts and go back** and commit first. **Discard and switch** loses uncommitted changes and attachments. |
| One edit was a mistake | Use **Changes → Discard this change** after reading the diff. Review associated images separately. |
| Sign-in expired | Keep the original tab open, sign in again in a new tab, then return and choose **Refresh after signing in**. |
| Another client pushed changes | Refresh inside Markbay. Preserve conflicting text as a separate note before discarding edits. Recheck the diff. |
| Network failure during a push | Inspect the target branch's latest GitHub commit and choose **Check last commit** before trying again. |
| A mistake was already committed | Follow [Restore a note](DEPLOY.md#maintenance-and-rollback). Rolling back the Worker leaves your Git history alone. |

## Paste from the web and use Sources

Open a note and choose Edit. Put the caret where the reference should go. If you have not chosen a position, the first citation goes at the end. Sources opens beside your note or above it in portrait. Drag its divider to resize it or double-click to reset. YouTube, PDF and PowerPoint share the same writing area. Switching tabs preserves the editor.

### Web clips

Paste a selection from a web page. Where clipboard HTML is available, headings, emphasis, lists, links, quotes and tables become Markdown. The first row becomes the table header. Spanning cells are expanded with empty cells. Use Ctrl+Shift+V or ⌘+Shift+V for plain text. If the browser supplies only text, rich content cannot be recovered.

The browser requests eligible HTTPS images from their original hosts without sending login credentials. Hosts can see the request. Supported files are staged in the note’s `assets/` folder. Cross-origin blocks, login restrictions and unsupported formats can prevent saving. In that case, check the warning and any original links or alt text. A pasted screenshot can replace a blocked image. Review the Markdown and combined binary limit before committing. Scripts and web page styling are omitted.

### YouTube

Paste a YouTube URL or select a detected video in the note. The player connects to YouTube when you open the video. If embedding is blocked, use the original page. Once connected, jump forward or back five seconds, select playback speed and choose Pause on insert. Insert writes a standard Markdown link. Select a timestamp in the note or the list to seek. Ctrl-click or ⌘-click an external link to open it separately.

On iPad mini, portrait stacks the player above the note. Landscape uses a split view. When the browser reports a smaller viewport for the keyboard, the player shrinks and a citation button appears above the keyboard. Floating or hardware keyboards may leave the view unchanged.

### PDF

Choose a repository PDF up to 13 MB, a local file or an HTTPS resource allowing cross-origin reads up to 26 MB. If a site blocks access, open a downloaded local copy. Encrypted documents may be unavailable.

Local files are temporary. Choose Attach before citing to stage a PDF up to 6.2 MB for the next reviewed commit. Existing plain-text citations will not change. Repository files use relative paths. Remote citations retain query parameters, so avoid links containing private access tokens.

Use the page field or arrows to navigate. Select the zoom percentage to fit the page. Cite writes a link with `#page=` when a file or URL exists. Select PDF text and choose Quote text to insert a Markdown quotation with its source. For scanned pages, select Crop and drag over the page to insert a snapshot and page reference. The original document remains unchanged. Video position and PDF page are stored in this browser only.

### PowerPoint

Open a note and choose **Sources → PowerPoint → Open local PPTX**, or drag one file onto the PowerPoint pane. Use a recent browser with native raw DEFLATE support. Choose an unencrypted `.pptx` of up to 50 MB and 500 slides. Older `.ppt` files must first be saved as `.pptx`. Repository presentations still open on GitHub.

**Read a slide.** Select a thumbnail, enter a slide number or use the arrows. Search matches titles, slide text and table cells. Press Enter for the next match. Clear the search to restore all thumbnails. The percentage resets zoom to fit. A crossed-out slide number indicates a hidden slide. Expand **Inspect text, tables and notes** to read the extracted content. Read-only branches allow viewing.

**Take an excerpt.** Place the caret in your note. Under **This slide**, choose Text, Tables or Speaker notes. For a single original picture, choose **Pictures** and select its thumbnail. **Full slide snapshot** captures the preview using the current quality setting. Choose **Crop** and drag to capture a region. **Cite** inserts the filename and original slide number as plain text, such as `Island.pptx · p. 3`. Excerpts include the same reference. **Insert slide content** combines the slide text, tables, pictures and citation, leaving out speaker notes.

**Convert a presentation.**

1. Choose **Convert deck**. Search filters the thumbnails only. Conversion uses presentation order and keeps the original slide numbers.
2. By default, slide titles become H2 headings. On a slide without a title placeholder, Markbay tries a large single line near the top, then uses the slide number. Text, nested lists, Markdown tables, original pictures and references are included. The first table row becomes the header. Merged cells may require editing. Speaker notes, snapshots and hidden slides are opt-in. Turn off original pictures to import text without attachments.
3. Choose **Insert in current note** or edit the proposed filename and choose **Create note**. A new note goes in the current folder. Existing notes are never overwritten by Create note.
4. Check **Changes**. Picture links are relative to the note’s `assets/` folder. The pending set can contain up to 100 new attachments and 50 MB total, with a 10 MB per-image limit. If the selection exceeds a limit, reduce the options or insert individual slides. Review the Markdown and all staged files before confirming a commit.

**Check the preview.** The static renderer approximates fonts, layout, formatting and shapes. Charts, SmartArt, animations, embedded objects and some image types may be omitted. Use the original presentation to verify details before taking a screenshot. Supported original pictures are PNG, JPEG, GIF and WebP. External media are not fetched. Very large expanded documents may exceed memory safeguards.

**Privacy.** The original file is read in this tab and never attached, uploaded or sent to an AI service. Closing Sources or changing notes releases the presentation. Drafts remain in the tab. A confirmed commit sends the selected material to GitHub through your Worker. Original pictures may include areas cropped out in PowerPoint. Review those images, filenames, hidden slides and notes for sensitive information. Only commit material you are allowed to share.
