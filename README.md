# OpenNLM — Open-Source Importer & Folders for NotebookLM

100% Free, MIT Open-Source, Zero-Login, Local-First companion extension for Google NotebookLM.

## Why OpenNLM?
- **Zero Login / Zero Third-Party Auth:** No Clerk, no external accounts, no cloud database.
- **100% Local Storage:** Folders, notebook tags, source queues, and custom prompts live strictly inside `chrome.storage.local`.
- **Minimal Permissions:** Host access is scoped strictly to `https://notebooklm.google.com/*`. Other pages are only read when you explicitly click **Clip** (`activeTab` + `scripting`).
- **No Bait-and-Switch Paywalls:** Free forever.

## Core Features
1. **Clean Web & YouTube Clipper:** Strips navigation, ads, cookie banners, and scripts; preserves headings, lists, code blocks, and Markdown tables with LLM token estimation.
2. **Batch Open-Tab Queue + Merged Markdown Packet:** Combine multiple articles/tabs into a single citation-indexed `.md` source packet to keep notebooks tidy and bypass source-count limits.
3. **Local Folders & Tags Drawer on NotebookLM:** Organize notebooks into color-coded folders with real-time filtering, plus full JSON backup export/import.
4. **1-Click Research Prompts:** Inject expert AI synthesis prompts directly into NotebookLM's chat input.
