(function (root) {
  'use strict';

  const STRIP_SELECTORS = [
    'script',
    'style',
    'noscript',
    'svg',
    'iframe',
    'nav',
    'footer',
    'aside',
    'form',
    '[role="navigation"]',
    '[role="banner"]',
    '[role="contentinfo"]',
    '[aria-label*="cookie" i]',
    '[class*="cookie" i]',
    '[id*="cookie" i]',
    '[class*="ad-" i]',
    '[class*="ads-" i]',
    '[class*="promo" i]',
    '[class*="newsletter" i]',
    '[class*="sidebar" i]'
  ];

  function estimateTokens(text) {
    return Math.ceil(String(text || '').length / 4);
  }

  function cleanText(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function tableToMarkdown(tableEl) {
    const rows = Array.from(tableEl.querySelectorAll('tr'));
    if (!rows.length) return '';
    const matrix = rows.map((tr) =>
      Array.from(tr.querySelectorAll('th, td')).map((cell) =>
        cleanText(cell.textContent).replace(/\|/g, '\\|')
      )
    ).filter((r) => r.some(Boolean));
    if (!matrix.length) return '';
    const colCount = Math.max(...matrix.map((r) => r.length));
    const pad = (r) => Array.from({ length: colCount }, (_, i) => r[i] || '');
    const header = pad(matrix[0]);
    const lines = [
      '| ' + header.join(' | ') + ' |',
      '| ' + header.map(() => '---').join(' | ') + ' |'
    ];
    for (let i = 1; i < matrix.length; i++) {
      lines.push('| ' + pad(matrix[i]).join(' | ') + ' |');
    }
    return '\n' + lines.join('\n') + '\n';
  }

  function inlineNodesToMd(node) {
    if (!node) return '';
    if (node.nodeType === 3) {
      return String(node.nodeValue || '').replace(/\s+/g, ' ');
    }
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'code' && (!node.parentElement || node.parentElement.tagName.toLowerCase() !== 'pre')) {
      const codeTxt = cleanText(node.textContent);
      return codeTxt ? '`' + codeTxt + '`' : '';
    }
    const inner = Array.from(node.childNodes).map(inlineNodesToMd).join('');
    if (tag === 'strong' || tag === 'b') {
      const t = inner.trim();
      return t ? `**${t}**` : '';
    }
    if (tag === 'em' || tag === 'i') {
      const t = inner.trim();
      return t ? `*${t}*` : '';
    }
    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      const label = inner.trim();
      if (!label) return '';
      if (href && /^https?:\/\//i.test(href)) return `[${label}](${href})`;
      return label;
    }
    return inner;
  }

  function blockNodeToMd(node, listDepth) {
    if (!node) return '';
    if (node.nodeType === 3) {
      return cleanText(node.nodeValue);
    }
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    const depth = listDepth || 0;

    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const txt = cleanText(node.textContent);
      return txt ? `${'#'.repeat(level)} ${txt}\n\n` : '';
    }
    if (tag === 'pre') {
      const code = String(node.textContent || '').trim();
      return code ? '```\n' + code + '\n```\n\n' : '';
    }
    if (tag === 'table') {
      return tableToMarkdown(node) + '\n';
    }
    if (tag === 'blockquote') {
      const txt = cleanText(node.textContent);
      return txt ? `> ${txt}\n\n` : '';
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.children).filter((c) => c.tagName && c.tagName.toLowerCase() === 'li');
      const lines = items.map((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '- ';
        const indent = '  '.repeat(depth);
        const directParts = [];
        const nestedParts = [];
        Array.from(li.childNodes).forEach((child) => {
          if (child.nodeType === 1 && (child.tagName.toLowerCase() === 'ul' || child.tagName.toLowerCase() === 'ol')) {
            nestedParts.push(blockNodeToMd(child, depth + 1));
          } else {
            directParts.push(inlineNodesToMd(child));
          }
        });
        const line = indent + prefix + cleanText(directParts.join(''));
        return nestedParts.length ? line + '\n' + nestedParts.join('').trimEnd() : line;
      }).filter(Boolean);
      return lines.length ? lines.join('\n') + '\n\n' : '';
    }
    if (tag === 'p') {
      const txt = cleanText(inlineNodesToMd(node));
      return txt ? txt + '\n\n' : '';
    }

    const childBlocks = Array.from(node.childNodes).map((c) => blockNodeToMd(c, depth)).join('');
    return childBlocks;
  }

  function sanitizeHttpUrl(rawUrl) {
    if (!rawUrl) return '';
    try {
      const parsed = new URL(String(rawUrl).trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href.replace(/[)\s<>]/g, encodeURI);
      }
    } catch {}
    return '';
  }

  function extractYouTubeInfo(doc, url) {
    const titleEl =
      doc.querySelector('h1.ytd-watch-metadata') ||
      doc.querySelector('h1 yt-formatted-string') ||
      doc.querySelector('meta[property="og:title"]');
    const title = titleEl
      ? (titleEl.getAttribute && titleEl.getAttribute('content') ? titleEl.getAttribute('content') : cleanText(titleEl.textContent))
      : cleanText(doc.title || 'YouTube Video');
    const channelEl =
      doc.querySelector('#channel-name a') ||
      doc.querySelector('ytd-channel-name a') ||
      doc.querySelector('link[itemprop="name"]');
    const channel = channelEl
      ? (channelEl.getAttribute && channelEl.getAttribute('content') ? channelEl.getAttribute('content') : cleanText(channelEl.textContent))
      : '';
    const descEl =
      doc.querySelector('#description-inline-expander') ||
      doc.querySelector('#description') ||
      doc.querySelector('meta[name="description"]');
    const description = descEl
      ? (descEl.getAttribute && descEl.getAttribute('content') ? descEl.getAttribute('content') : cleanText(descEl.textContent))
      : '';

    const transcriptNodes = doc.querySelectorAll('ytd-transcript-segment-renderer');
    const transcriptLines = Array.from(transcriptNodes).map((seg) => {
      const ts = cleanText((seg.querySelector('.segment-timestamp') || {}).textContent);
      const txt = cleanText((seg.querySelector('.segment-text') || {}).textContent);
      return ts && txt ? `[${ts}] ${txt}` : txt;
    }).filter(Boolean);

    const safeUrl = sanitizeHttpUrl(url);
    const parts = [
      `# ${title}`,
      safeUrl ? `\n- **Source URL:** ${safeUrl}` : '',
      channel ? `- **Channel:** ${channel}` : '',
      description ? `\n## Description\n${description}\n` : '',
      transcriptLines.length ? `## Transcript\n${transcriptLines.join('\n')}\n` : '\n> Tip: Paste the YouTube URL directly into NotebookLM for full audio/caption indexing.\n'
    ].filter(Boolean);

    const markdown = parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return {
      title,
      url: safeUrl,
      kind: 'youtube',
      markdown,
      tokens: estimateTokens(markdown)
    };
  }

  function extractDocumentToMarkdown(doc, url) {
    if (!doc) return { title: '', url: url || '', kind: 'article', markdown: '', tokens: 0 };
    const effectiveUrl = url || (doc.location && doc.location.href) || '';
    if (/youtube\.com\/watch/i.test(effectiveUrl)) {
      return extractYouTubeInfo(doc, effectiveUrl);
    }

    const title = cleanText(
      (doc.querySelector('h1') && doc.querySelector('h1').textContent) ||
      doc.title ||
      effectiveUrl ||
      'Untitled Page'
    );

    const sourceRoot = doc.querySelector('article, main, [role="main"]') || doc.body || doc.documentElement;
    if (!sourceRoot) {
      return { title, url: effectiveUrl, kind: 'article', markdown: `# ${title}\n`, tokens: estimateTokens(title) };
    }

    const clone = sourceRoot.cloneNode(true);
    STRIP_SELECTORS.forEach((sel) => {
      clone.querySelectorAll(sel).forEach((el) => el.remove());
    });

    let bodyMd = blockNodeToMd(clone, 0).replace(/\n{3,}/g, '\n\n').trim();
    if (!bodyMd) {
      bodyMd = cleanText(clone.textContent);
    }
    const header = [
      `# ${title}`,
      effectiveUrl ? `Source: ${effectiveUrl}` : '',
      ''
    ].filter((x) => x !== undefined).join('\n');

    const markdown = (header + '\n' + bodyMd).replace(/\n{3,}/g, '\n\n').trim();
    return {
      title,
      url: effectiveUrl,
      kind: 'article',
      markdown,
      tokens: estimateTokens(markdown)
    };
  }

  function mergeSourcesToMarkdown(items, packetTitle) {
    const list = Array.isArray(items) ? items : [];
    const heading = `# ${packetTitle || 'OpenNLM Merged Research Packet'}`;
    const meta = `Generated: ${new Date().toISOString().slice(0, 10)} • Sources: ${list.length}`;
    const toc = list.map((it, i) => {
      const safeUrl = sanitizeHttpUrl(it.url);
      const label = cleanText(it.title || safeUrl || 'Source').replace(/[\[\]]/g, '');
      return safeUrl ? `${i + 1}. [${label}](${safeUrl})` : `${i + 1}. ${label}`;
    }).join('\n');
    const sections = list.map((it, i) => {
      const safeUrl = sanitizeHttpUrl(it.url);
      const content = it.markdown || (safeUrl ? `Source URL: ${safeUrl}` : '');
      return `---\n\n## [Source ${i + 1}] ${cleanText(it.title || safeUrl || 'Untitled')}\n${safeUrl ? `URL: ${safeUrl}\n\n` : ''}${content}`;
    }).join('\n\n');

    return [heading, meta, '## Table of Contents', toc, sections].filter(Boolean).join('\n\n');
  }

  root.OpenNLMExtractor = {
    estimateTokens,
    extractDocumentToMarkdown,
    mergeSourcesToMarkdown
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
