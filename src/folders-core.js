(function (root) {
  'use strict';

  const DEFAULT_PROMPTS = [
    {
      id: 'exec-synthesis',
      name: 'Executive Synthesis',
      text: 'Synthesize all selected sources into: (1) 5 key takeaways with source citations, (2) points of consensus vs disagreement, and (3) top 3 immediate actions.'
    },
    {
      id: 'contradictions',
      name: 'Find Contradictions & Gaps',
      text: 'Compare the claims across all sources. List every contradiction, unsupported assumption, and missing evidence gap in a structured Markdown table.'
    },
    {
      id: 'action-table',
      name: 'Action Plan Table',
      text: 'Turn these sources into a concrete execution roadmap table with columns: Step, Owner/Skill Needed, Effort, Expected Impact, and Source Citation.'
    },
    {
      id: 'study-faq',
      name: 'Study Guide & Quiz',
      text: 'Create a concise study guide with core definitions, 5 frequently asked questions with answers, and 5 self-test questions based strictly on the sources.'
    },
    {
      id: 'tech-spec',
      name: 'Technical Architecture Spec',
      text: 'Extract all technical constraints, APIs, data flows, and edge cases from the sources into an engineering specification ready for implementation.'
    }
  ];

  function createEmptyState() {
    return {
      version: 1,
      folders: [
        { id: 'fld-research', name: 'Deep Research', color: '#6366f1', parentId: null },
        { id: 'fld-work', name: 'Work & Clients', color: '#059669', parentId: null }
      ],
      assignments: {}, // notebookKey -> { folderId, tags: [], pinned: false, title }
      queue: [],       // [{ id, title, url, kind, markdown, tokens, addedAt }]
      prompts: JSON.parse(JSON.stringify(DEFAULT_PROMPTS))
    };
  }

  function sanitizeHexColor(color) {
    return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim())
      ? color.trim()
      : '#6366f1';
  }

  function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;
    const rawFolders = Array.isArray(raw.folders) ? raw.folders : base.folders;
    return {
      version: 1,
      folders: rawFolders.map((f) => ({
        id: String(f.id || makeId('fld')),
        name: String(f.name || 'Folder').trim() || 'Folder',
        color: sanitizeHexColor(f.color),
        parentId: f.parentId || null
      })),
      assignments: raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {},
      queue: Array.isArray(raw.queue) ? raw.queue : [],
      prompts: Array.isArray(raw.prompts) && raw.prompts.length ? raw.prompts : base.prompts
    };
  }

  function makeId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function addFolder(state, name, color, parentId) {
    const next = normalizeState(state);
    const clean = String(name || '').trim();
    if (!clean) return next;
    next.folders = next.folders.concat([{
      id: makeId('fld'),
      name: clean,
      color: sanitizeHexColor(color),
      parentId: parentId || null
    }]);
    return next;
  }

  function deleteFolder(state, folderId) {
    const next = normalizeState(state);
    next.folders = next.folders.filter((f) => f.id !== folderId && f.parentId !== folderId);
    const updatedAssignments = {};
    for (const [key, val] of Object.entries(next.assignments)) {
      updatedAssignments[key] = val.folderId === folderId
        ? Object.assign({}, val, { folderId: null })
        : val;
    }
    next.assignments = updatedAssignments;
    return next;
  }

  function assignNotebook(state, notebookKey, folderId, title, tags) {
    const next = normalizeState(state);
    const prev = next.assignments[notebookKey] || { folderId: null, tags: [], pinned: false, title: '' };
    next.assignments = Object.assign({}, next.assignments, {
      [notebookKey]: {
        folderId: folderId !== undefined ? folderId : prev.folderId,
        tags: Array.isArray(tags) ? tags : prev.tags,
        pinned: prev.pinned,
        title: title || prev.title || notebookKey
      }
    });
    return next;
  }

  function addToQueue(state, item) {
    const next = normalizeState(state);
    if (!item || (!item.url && !item.markdown)) return next;
    const deduped = next.queue.filter((q) => !item.url || q.url !== item.url);
    const entry = {
      id: item.id || makeId('src'),
      title: String(item.title || item.url || 'Untitled').trim(),
      url: String(item.url || '').trim(),
      kind: item.kind || 'article',
      markdown: String(item.markdown || ''),
      tokens: Number(item.tokens || 0),
      addedAt: item.addedAt || new Date().toISOString()
    };
    next.queue = [entry].concat(deduped);
    return next;
  }

  function removeFromQueue(state, itemId) {
    const next = normalizeState(state);
    next.queue = next.queue.filter((q) => q.id !== itemId);
    return next;
  }

  function addPrompt(state, name, text) {
    const next = normalizeState(state);
    if (!String(name || '').trim() || !String(text || '').trim()) return next;
    next.prompts = next.prompts.concat([{
      id: makeId('prm'),
      name: String(name).trim(),
      text: String(text).trim()
    }]);
    return next;
  }

  function exportBackupJson(state) {
    return JSON.stringify(normalizeState(state), null, 2);
  }

  function importBackupJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.folders)) {
      throw new Error('Invalid OpenNLM backup JSON');
    }
    return normalizeState(parsed);
  }

  root.OpenNLMCore = {
    DEFAULT_PROMPTS,
    createEmptyState,
    normalizeState,
    addFolder,
    deleteFolder,
    assignNotebook,
    addToQueue,
    removeFromQueue,
    addPrompt,
    exportBackupJson,
    importBackupJson
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
