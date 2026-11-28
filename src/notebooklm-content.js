(function () {
  'use strict';

  const Core = globalThis.OpenNLMCore;
  if (!Core) return;

  let state = Core.createEmptyState();
  let activeFolderFilter = 'ALL';
  let activeDrawerTab = 'folders';
  let drawerOpen = false;
  let fabEl = null;
  let drawerEl = null;

  function loadState(cb) {
    chrome.storage.local.get(['opennlmState'], (res) => {
      state = Core.normalizeState(res.opennlmState);
      if (cb) cb();
    });
  }

  function saveState(next, cb) {
    state = Core.normalizeState(next);
    chrome.storage.local.set({ opennlmState: state }, () => {
      renderDrawer();
      applyFolderFilterToPage();
      if (cb) cb();
    });
  }

  function showToast(msg) {
    if (!drawerEl) return;
    const t = drawerEl.querySelector('.opennlm-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('visible');
    setTimeout(() => t.classList.remove('visible'), 2500);
  }

  function detectVisibleNotebooks() {
    const found = [];
    const seen = new Set();
    const links = document.querySelectorAll('a[href*="/notebook/"]');
    links.forEach((a) => {
      const href = a.getAttribute('href') || '';
      const match = href.match(/\/notebook\/([^/?#]+)/);
      if (!match) return;
      const key = match[1];
      if (seen.has(key)) return;
      seen.add(key);
      const card = a.closest('mat-card, [role="listitem"], .project-button, project-button') || a;
      const title = (a.textContent || card.textContent || 'Notebook ' + key.slice(0, 6))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 70);
      found.push({ key, title, el: card });
    });
    return found;
  }

  function applyFolderFilterToPage() {
    const notebooks = detectVisibleNotebooks();
    notebooks.forEach((nb) => {
      if (activeFolderFilter === 'ALL') {
        nb.el.classList.remove('opennlm-hidden-nb');
        return;
      }
      const assigned = state.assignments[nb.key];
      const matches = assigned && assigned.folderId === activeFolderFilter;
      if (matches) {
        nb.el.classList.remove('opennlm-hidden-nb');
      } else {
        nb.el.classList.add('opennlm-hidden-nb');
      }
    });
  }

  function injectPromptIntoChat(promptText) {
    const candidates = document.querySelectorAll(
      'textarea[aria-label], textarea, div[contenteditable="true"][role="textbox"]'
    );
    let target = null;
    for (const el of candidates) {
      if (el.closest('.opennlm-drawer')) continue;
      if (el.offsetParent !== null) {
        target = el;
        break;
      }
    }
    if (!target) {
      navigator.clipboard.writeText(promptText).then(() => {
        showToast('Open a notebook chat first — prompt copied to clipboard!');
      });
      return;
    }

    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
      target.focus();
      target.value = promptText;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      target.focus();
      target.textContent = promptText;
      target.dispatchEvent(new InputEvent('input', { bubbles: true, data: promptText }));
    }
    showToast('Prompt inserted into NotebookLM chat');
  }

  function tryOpenAddSourceAndCopy(textToCopy, toastLabel) {
    navigator.clipboard.writeText(textToCopy).catch(() => {});
    const buttons = Array.from(document.querySelectorAll('button'));
    const addBtn = buttons.find((b) => {
      if (b.closest('.opennlm-drawer')) return false;
      const t = ((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '')).toLowerCase();
      return t.includes('add source') || t.includes('add sources') || t.includes('thêm nguồn');
    });
    if (addBtn) addBtn.click();
    showToast(toastLabel + ' (copied to clipboard)');
  }

  function renderFoldersTab(body) {
    const createCard = document.createElement('div');
    createCard.className = 'opennlm-card';
    const row = document.createElement('div');
    row.className = 'opennlm-row';
    const nameInput = document.createElement('input');
    nameInput.className = 'opennlm-input';
    nameInput.placeholder = 'New folder name...';
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = '#6366f1';
    colorInput.style.width = '36px';
    colorInput.style.height = '30px';
    colorInput.style.border = 'none';
    const addBtn = document.createElement('button');
    addBtn.className = 'opennlm-btn opennlm-btn-primary';
    addBtn.textContent = '+ Add';
    addBtn.addEventListener('click', () => {
      if (!nameInput.value.trim()) return;
      saveState(Core.addFolder(state, nameInput.value, colorInput.value));
    });
    row.append(nameInput, colorInput, addBtn);
    createCard.appendChild(row);
    body.appendChild(createCard);

    const listCard = document.createElement('div');
    listCard.className = 'opennlm-card';
    const allItem = document.createElement('div');
    allItem.className = 'opennlm-folder-item' + (activeFolderFilter === 'ALL' ? ' active' : '');
    allItem.style.cursor = 'pointer';
    allItem.textContent = 'All Notebooks';
    allItem.addEventListener('click', () => {
      activeFolderFilter = 'ALL';
      renderDrawer();
      applyFolderFilterToPage();
    });
    listCard.appendChild(allItem);

    state.folders.forEach((f) => {
      const fRow = document.createElement('div');
      fRow.className = 'opennlm-folder-item' + (activeFolderFilter === f.id ? ' active' : '');
      const left = document.createElement('span');
      left.style.cursor = 'pointer';
      left.style.flex = '1';
      const dot = document.createElement('span');
      dot.className = 'opennlm-dot';
      dot.style.backgroundColor = /^#[0-9a-fA-F]{6}$/.test(f.color || '') ? f.color : '#6366f1';
      left.appendChild(dot);
      left.appendChild(document.createTextNode(f.name));
      left.addEventListener('click', () => {
        activeFolderFilter = f.id;
        renderDrawer();
        applyFolderFilterToPage();
      });

      const del = document.createElement('button');
      del.className = 'opennlm-btn';
      del.textContent = '×';
      del.style.padding = '2px 7px';
      del.addEventListener('click', () => {
        if (activeFolderFilter === f.id) activeFolderFilter = 'ALL';
        saveState(Core.deleteFolder(state, f.id));
      });
      fRow.append(left, del);
      listCard.appendChild(fRow);
    });
    body.appendChild(listCard);

    const assignCard = document.createElement('div');
    assignCard.className = 'opennlm-card';
    const heading = document.createElement('div');
    heading.style.fontWeight = '700';
    heading.style.marginBottom = '6px';
    const detected = detectVisibleNotebooks();
    heading.textContent = `Assign Notebooks (${detected.length} detected)`;
    assignCard.appendChild(heading);

    if (!detected.length) {
      const note = document.createElement('div');
      note.style.fontSize = '11.5px';
      note.style.color = '#64748b';
      note.textContent = 'Open the NotebookLM home grid to assign notebooks into folders.';
      assignCard.appendChild(note);
    } else {
      detected.forEach((nb) => {
        const nbRow = document.createElement('div');
        nbRow.className = 'opennlm-list-item';
        const title = document.createElement('span');
        title.style.flex = '1';
        title.style.overflow = 'hidden';
        title.style.textOverflow = 'ellipsis';
        title.style.whiteSpace = 'nowrap';
        title.textContent = nb.title;

        const sel = document.createElement('select');
        sel.className = 'opennlm-select';
        sel.style.width = '120px';
        const noneOpt = document.createElement('option');
        noneOpt.value = '';
        noneOpt.textContent = 'Unassigned';
        sel.appendChild(noneOpt);
        state.folders.forEach((f) => {
          const opt = document.createElement('option');
          opt.value = f.id;
          opt.textContent = f.name;
          sel.appendChild(opt);
        });
        const current = state.assignments[nb.key];
        sel.value = (current && current.folderId) || '';
        sel.addEventListener('change', () => {
          saveState(Core.assignNotebook(state, nb.key, sel.value || null, nb.title));
        });

        nbRow.append(title, sel);
        assignCard.appendChild(nbRow);
      });
    }
    body.appendChild(assignCard);
  }

  function renderQueueTab(body) {
    const card = document.createElement('div');
    card.className = 'opennlm-card';
    const top = document.createElement('div');
    top.className = 'opennlm-row';
    top.style.justifyContent = 'space-between';

    const label = document.createElement('strong');
    label.textContent = `Queued Sources (${state.queue.length})`;
    const copyAllUrls = document.createElement('button');
    copyAllUrls.className = 'opennlm-btn opennlm-btn-primary';
    copyAllUrls.textContent = 'Copy All URLs & Add';
    copyAllUrls.disabled = state.queue.length === 0;
    copyAllUrls.addEventListener('click', () => {
      const urls = state.queue.map((q) => q.url).filter(Boolean).join('\n');
      tryOpenAddSourceAndCopy(urls, `Copied ${state.queue.length} URLs`);
    });
    top.append(label, copyAllUrls);
    card.appendChild(top);

    if (!state.queue.length) {
      const empty = document.createElement('div');
      empty.style.marginTop = '8px';
      empty.style.color = '#64748b';
      empty.style.fontSize = '12px';
      empty.textContent = 'Clip pages or open tabs using the OpenNLM toolbar icon, then import them here.';
      card.appendChild(empty);
    } else {
      state.queue.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'opennlm-list-item';
        const info = document.createElement('div');
        info.style.flex = '1';
        info.style.minWidth = '0';
        const title = document.createElement('div');
        title.style.fontWeight = '600';
        title.style.overflow = 'hidden';
        title.style.textOverflow = 'ellipsis';
        title.style.whiteSpace = 'nowrap';
        title.textContent = item.title;
        const sub = document.createElement('div');
        sub.style.fontSize = '10.5px';
        sub.style.color = '#64748b';
        sub.textContent = `~${item.tokens || 0} tokens`;
        info.append(title, sub);

        const copyMd = document.createElement('button');
        copyMd.className = 'opennlm-btn';
        copyMd.textContent = 'Copy MD';
        copyMd.addEventListener('click', () => {
          tryOpenAddSourceAndCopy(item.markdown || item.url, 'Markdown copied');
        });

        const rm = document.createElement('button');
        rm.className = 'opennlm-btn';
        rm.textContent = '×';
        rm.addEventListener('click', () => saveState(Core.removeFromQueue(state, item.id)));

        row.append(info, copyMd, rm);
        card.appendChild(row);
      });
    }
    body.appendChild(card);
  }

  function renderPromptsTab(body) {
    const card = document.createElement('div');
    card.className = 'opennlm-card';
    const title = document.createElement('strong');
    title.textContent = '1-Click Research Prompts';
    card.appendChild(title);

    state.prompts.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'opennlm-list-item';
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      const head = document.createElement('div');
      head.className = 'opennlm-row';
      head.style.justifyContent = 'space-between';
      const name = document.createElement('strong');
      name.textContent = p.name;
      const runBtn = document.createElement('button');
      runBtn.className = 'opennlm-btn opennlm-btn-primary';
      runBtn.textContent = 'Insert →';
      runBtn.addEventListener('click', () => injectPromptIntoChat(p.text));
      head.append(name, runBtn);
      const preview = document.createElement('div');
      preview.style.fontSize = '11px';
      preview.style.color = '#475569';
      preview.textContent = p.text;
      row.append(head, preview);
      card.appendChild(row);
    });
    body.appendChild(card);
  }

  function renderDrawer() {
    if (!fabEl || !drawerEl) return;
    const badge = fabEl.querySelector('.opennlm-badge');
    if (badge) badge.textContent = String(state.queue.length);

    if (drawerOpen) {
      drawerEl.classList.add('open');
    } else {
      drawerEl.classList.remove('open');
    }

    drawerEl.querySelectorAll('.opennlm-dtab').forEach((t) => {
      t.classList.toggle('active', t.dataset.dtab === activeDrawerTab);
    });

    const body = drawerEl.querySelector('.opennlm-drawer-body');
    const toast = document.createElement('div');
    toast.className = 'opennlm-toast';
    body.textContent = '';
    body.appendChild(toast);

    if (activeDrawerTab === 'folders') renderFoldersTab(body);
    else if (activeDrawerTab === 'queue') renderQueueTab(body);
    else renderPromptsTab(body);
  }

  function mountUi() {
    if (document.querySelector('.opennlm-fab')) return;
    fabEl = document.createElement('button');
    fabEl.type = 'button';
    fabEl.className = 'opennlm-fab';
    fabEl.textContent = 'OpenNLM ';
    const badge = document.createElement('span');
    badge.className = 'opennlm-badge';
    badge.textContent = '0';
    fabEl.appendChild(badge);
    fabEl.addEventListener('click', () => {
      drawerOpen = !drawerOpen;
      renderDrawer();
    });

    drawerEl = document.createElement('aside');
    drawerEl.className = 'opennlm-drawer';

    const header = document.createElement('div');
    header.className = 'opennlm-drawer-header';
    const hTitle = document.createElement('span');
    hTitle.className = 'opennlm-drawer-title';
    hTitle.textContent = 'OpenNLM • Zero-Login OSS';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'opennlm-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      drawerOpen = false;
      renderDrawer();
    });
    header.append(hTitle, closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'opennlm-drawer-tabs';
    [
      ['folders', 'Folders'],
      ['queue', 'Queue'],
      ['prompts', 'Prompts']
    ].forEach(([id, label]) => {
      const btn = document.createElement('button');
      btn.className = 'opennlm-dtab';
      btn.dataset.dtab = id;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        activeDrawerTab = id;
        renderDrawer();
      });
      tabs.appendChild(btn);
    });

    const body = document.createElement('div');
    body.className = 'opennlm-drawer-body';

    drawerEl.append(header, tabs, body);
    document.body.append(fabEl, drawerEl);
    renderDrawer();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.opennlmState) {
      state = Core.normalizeState(changes.opennlmState.newValue);
      renderDrawer();
      applyFolderFilterToPage();
    }
  });

  let filterScheduled = false;
  const observer = new MutationObserver(() => {
    if (filterScheduled) return;
    filterScheduled = true;
    requestAnimationFrame(() => {
      filterScheduled = false;
      applyFolderFilterToPage();
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  loadState(() => {
    mountUi();
    applyFolderFilterToPage();
  });
})();
