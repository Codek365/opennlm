(function () {
  'use strict';

  const Core = globalThis.OpenNLMCore;
  const Extractor = globalThis.OpenNLMExtractor;
  const Export = globalThis.SharedExport;
  const LeadBanner = globalThis.SharedLeadBanner;

  let state = Core.createEmptyState();
  let activeTab = null;
  let openHttpTabs = [];

  const $ = (id) => document.getElementById(id);

  function showToast(msg, isError) {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'status-toast visible' + (isError ? ' error' : '');
    setTimeout(() => {
      el.className = 'status-toast';
    }, 2500);
  }

  function saveState(next, msg) {
    state = Core.normalizeState(next);
    chrome.storage.local.set({ opennlmState: state }, () => {
      renderAll();
      if (msg) showToast(msg);
    });
  }

  function extractFromTab(tabId) {
    return new Promise((resolve) => {
      chrome.scripting.executeScript(
        {
          target: { tabId },
          files: ['src/extractor.js']
        },
        () => {
          if (chrome.runtime.lastError) {
            return resolve(null);
          }
          chrome.scripting.executeScript(
            {
              target: { tabId },
              func: () => globalThis.OpenNLMExtractor.extractDocumentToMarkdown(document, location.href)
            },
            (results) => {
              if (chrome.runtime.lastError || !results || !results[0]) return resolve(null);
              resolve(results[0].result);
            }
          );
        }
      );
    });
  }

  function renderOpenTabs() {
    const list = $('openTabsList');
    list.textContent = '';
    if (!openHttpTabs.length) {
      list.innerHTML = '<div class="empty-state">No clippable web tabs found.</div>';
      return;
    }
    openHttpTabs.forEach((t) => {
      const row = document.createElement('label');
      row.className = 'tab-check-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = String(t.id);
      if (activeTab && t.id === activeTab.id) cb.checked = true;
      const span = document.createElement('span');
      span.className = 'tab-check-title';
      span.textContent = t.title || t.url;
      row.append(cb, span);
      list.appendChild(row);
    });
  }

  function renderQueue() {
    $('queueCountTab').textContent = String(state.queue.length);
    const list = $('queueList');
    list.textContent = '';
    if (!state.queue.length) {
      const empty = document.createElement('div');
      empty.className = 'card empty-state';
      empty.textContent = 'Queue is empty. Clip pages or select open tabs in the first tab.';
      list.appendChild(empty);
      return;
    }
    state.queue.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'queue-item';
      const left = document.createElement('div');
      left.style.minWidth = '0';
      left.style.flex = '1';
      const title = document.createElement('div');
      title.className = 'queue-item-title';
      title.textContent = item.title;
      const meta = document.createElement('div');
      meta.className = 'queue-item-meta';
      meta.textContent = `~${item.tokens || 0} tokens • ${item.kind}`;
      left.append(title, meta);

      const rm = document.createElement('button');
      rm.className = 'btn btn-sm';
      rm.textContent = '×';
      rm.addEventListener('click', () => saveState(Core.removeFromQueue(state, item.id)));
      card.append(left, rm);
      list.appendChild(card);
    });
  }

  function renderAll() {
    renderQueue();
    $('backupSummary').textContent = `${state.folders.length} folders • ${Object.keys(state.assignments).length} assigned notebooks • ${state.prompts.length} prompts`;
  }

  function bindTabs() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        $('tab-' + btn.dataset.tab).classList.add('active');
      });
    });
  }

  function bindEvents() {
    $('clipActiveBtn').addEventListener('click', async () => {
      if (!activeTab || !/^https?:/i.test(activeTab.url || '')) {
        return showToast('Open a normal http/https webpage to clip', true);
      }
      const doc = await extractFromTab(activeTab.id);
      if (!doc) return showToast('Could not clip this page', true);
      saveState(Core.addToQueue(state, doc), `Clipped (~${doc.tokens} tokens)`);
    });

    $('queueUrlBtn').addEventListener('click', () => {
      if (!activeTab || !/^https?:/i.test(activeTab.url || '')) {
        return showToast('Open an http/https webpage first', true);
      }
      saveState(Core.addToQueue(state, {
        title: activeTab.title || activeTab.url,
        url: activeTab.url,
        kind: 'url',
        markdown: `Source URL: ${activeTab.url}`,
        tokens: 15
      }), 'URL added to queue');
    });

    $('queueSelectedTabsBtn').addEventListener('click', async () => {
      const checkedIds = Array.from(document.querySelectorAll('#openTabsList input:checked')).map((c) => Number(c.value));
      if (!checkedIds.length) return showToast('Select at least 1 tab', true);

      const includesOtherTabs = checkedIds.some((id) => !activeTab || id !== activeTab.id);
      if (includesOtherTabs && chrome.permissions && chrome.permissions.request) {
        try {
          await new Promise((resolve) => {
            chrome.permissions.request({ origins: ['https://*/*', 'http://*/*'] }, () => resolve());
          });
        } catch {}
      }

      let next = state;
      let fullClips = 0;
      let urlStubs = 0;
      for (const tid of checkedIds) {
        const tabObj = openHttpTabs.find((t) => t.id === tid);
        const doc = await extractFromTab(tid);
        if (doc) {
          next = Core.addToQueue(next, doc);
          fullClips++;
        } else if (tabObj) {
          next = Core.addToQueue(next, { title: tabObj.title, url: tabObj.url, kind: 'url', markdown: `Source: ${tabObj.url}`, tokens: 10 });
          urlStubs++;
        }
      }
      const summary = urlStubs > 0
        ? `Queued ${fullClips} full clip(s), ${urlStubs} URL-only`
        : `Queued ${fullClips} full clip(s)`;
      saveState(next, summary);
    });

    $('downloadMergedMdBtn').addEventListener('click', () => {
      if (!state.queue.length) return showToast('Queue is empty', true);
      const md = Extractor.mergeSourcesToMarkdown(state.queue, 'OpenNLM Research Packet');
      Export.downloadBlob(md, 'opennlm-merged-sources.md', 'text/markdown;charset=utf-8');
      showToast('Downloaded merged Markdown packet');
    });

    $('copyUrlsBtn').addEventListener('click', () => {
      const urls = state.queue.map((q) => q.url).filter(Boolean).join('\n');
      if (!urls) return showToast('No URLs in queue', true);
      navigator.clipboard.writeText(urls)
        .then(() => showToast('Copied all URLs'))
        .catch(() => showToast('Clipboard write blocked by browser', true));
    });

    $('openNotebookLmBtn').addEventListener('click', () => {
      chrome.tabs.create({ url: 'https://notebooklm.google.com/' });
    });

    $('clearQueueBtn').addEventListener('click', () => {
      saveState(Object.assign({}, state, { queue: [] }), 'Queue cleared');
    });

    $('addPromptBtn').addEventListener('click', () => {
      const n = $('promptNameInput').value.trim();
      const t = $('promptTextInput').value.trim();
      if (!n || !t) return showToast('Enter both title and prompt', true);
      $('promptNameInput').value = '';
      $('promptTextInput').value = '';
      saveState(Core.addPrompt(state, n, t), 'Prompt saved locally');
    });

    $('exportBackupBtn').addEventListener('click', () => {
      Export.downloadBlob(Core.exportBackupJson(state), 'opennlm-backup.json', 'application/json');
      showToast('Backup JSON exported');
    });

    $('importBackupInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = Core.importBackupJson(String(reader.result || ''));
          saveState(imported, 'Backup restored');
        } catch {
          showToast('Invalid JSON backup file', true);
        }
      };
      reader.readAsText(file);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindTabs();
    bindEvents();
    chrome.storage.local.get(['opennlmState'], (res) => {
      state = Core.normalizeState(res.opennlmState);
      renderAll();
    });
    if (chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ currentWindow: true }, (tabs) => {
        const all = tabs || [];
        activeTab = all.find((t) => t.active) || all[0] || null;
        openHttpTabs = all.filter((t) => /^https?:\/\//i.test(t.url || ''));
        $('activeTabTitle').textContent = activeTab ? (activeTab.title || activeTab.url) : 'No active tab';
        renderOpenTabs();
      });
    }
    if (LeadBanner) {
      LeadBanner.renderLeadFooter($('leadFooter'), 'opennlm');
    }
  });
})();
