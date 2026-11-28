# Chrome Web Store Listing Kit — OpenNLM

## 1. Store Title (<= 75 chars)
`OpenNLM — Open-Source Importer & Folders for NotebookLM`

## 2. Summary / Short Description (<= 132 chars)
`100% free open-source, zero-login toolkit for NotebookLM: local folders, clean web & YouTube clipper, merged Markdown, and prompts.`

## 3. Category & Language
- **Category:** Productivity
- **Language:** English

## 4. Detailed Description
Organize Google NotebookLM and import clean research sources without forced logins, third-party auth servers, or bait-and-switch paywalls.

**OpenNLM** is 100% MIT Open-Source, zero-login, and local-first:

**Local Folders & Notebook Filtering**
- Create color-coded folders inside the sleek NotebookLM side drawer
- Assign notebooks to folders and filter your NotebookLM home grid instantly
- Full JSON Backup Export & Import — your organization stays yours forever

**Clean Web & YouTube Clipper + Token Estimator**
- 1-click clip any article into clean Markdown (strips navs, ads, footers, and cookie banners while keeping headings, lists, code blocks, and tables)
- Extracts YouTube video metadata, descriptions, and open transcript panels
- Displays estimated LLM token count per clipped page

**Batch Open-Tab Queue & Merged Markdown Packet**
- Select multiple open browser tabs and queue them in one click
- Combine queued articles into a single citation-indexed **Merged .MD Research Packet** (great for keeping notebooks clean and staying within source limits)
- 1-click Copy All URLs to paste straight into NotebookLM's Add Source dialog

**1-Click Expert Research Prompts**
- Includes curated synthesis, contradiction-finder, action-table, study-guide, and technical-spec prompts — plus save your own custom prompts locally

**Zero-Login Privacy Guarantee**
- No Clerk, no external database, no cookie scraping
- Host permission scoped strictly to `https://notebooklm.google.com/*`

---
MIT Open-Source by **CodeK365 AI Studio** (codek365@gmail.com). Need custom Enterprise RAG or private AI Agents for your team? Connect via the popup link.

## 5. Privacy Practices Tab (Copy-Paste)
- **Privacy Policy URL:** `https://codek365.github.io/ai-tools/privacy/opennlm.html`
- **Single Purpose Description:**
  `OpenNLM organizes Google NotebookLM notebooks into local folders, clips user-selected webpages into clean Markdown queues, and inserts local research prompts.`
- **Permission Justifications:**
  - `storage`: `Saves local folders, notebook assignments, queued web clips, and custom prompt templates exclusively on the user's device.`
  - `activeTab` & `scripting`: `Extracts the active webpage's article text into clean Markdown only when the user explicitly clicks Clip or Batch Queue.`
  - `tabs`: `Lists open HTTP/HTTPS tab titles and URLs in the popup so the user can select multiple tabs to clip on demand.`
  - `Host access (https://notebooklm.google.com/*)`: `Renders the local OpenNLM Folders, Queue Importer, and Prompt Drawer directly inside NotebookLM.`
- **Data Usage Disclosures:** Check **"I do not collect or use user data"**.

## 6. Launch Post Draft (Reddit `r/notebooklm`, `r/ClaudeAI`, `r/ObsidianMD`)
**Title:** I built OpenNLM — a 100% free, MIT open-source, zero-login Folders & Clean Markdown Importer for NotebookLM

**Body:**
A lot of folks in `r/notebooklm` have been frustrated by extensions locking basic folders behind monthly subscriptions or requiring third-party logins (Clerk/external servers).

I built **OpenNLM** as a clean, open-source, zero-login alternative:
- **Zero Login / Zero External Servers:** Everything lives in `chrome.storage.local` with 1-click JSON export/import backup.
- **Minimal Permissions:** Host permission is strictly `notebooklm.google.com/*` — other tabs are only read when you explicitly click Clip.
- **Merged Markdown Packet:** Batch-select 10+ open research tabs and merge them into 1 clean, citation-indexed `.md` source file (with token counts!).
- **Folders + 1-Click Research Prompts** inside a collapsible NotebookLM drawer.

100% free forever, MIT licensed. Feedback & PRs welcome!
