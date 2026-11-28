(function (root) {
  'use strict';

  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  const encoder = new TextEncoder();

  function cleanCellString(val, flattenNewlines) {
    if (val === null || val === undefined) return '';
    let s = String(val);
    // Strip illegal XML 1.0 control characters and non-characters (\uFFFE, \uFFFF)
    s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');
    if (flattenNewlines) {
      s = s.replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    }
    return s;
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colIndexToName(index) {
    let n = index + 1;
    let name = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function isSafeNumericValue(val) {
    if (typeof val === 'number') {
      return Number.isFinite(val) && Math.abs(val) < 1e11;
    }
    if (typeof val !== 'string') return false;
    const trimmed = val.trim();
    if (!trimmed) return false;
    // Preserve leading zeros (e.g., "00192", "0912345678")
    if (/^-?0\d/.test(trimmed)) return false;
    if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) return false;
    const intPart = trimmed.replace(/^-/, '').split('.')[0];
    // Preserve long IDs (>11 digits) as strings so Excel never turns them into 1.23E+15
    if (intPart.length > 11) return false;
    const num = Number(trimmed);
    return Number.isFinite(num);
  }

  function neutralizeFormula(str) {
    if (!str) return str;
    // Allow plain negative numbers like -42.5, block spreadsheet formula triggers (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(?:\.\d+)?$/.test(str)) {
      return "'" + str;
    }
    return str;
  }

  function escapeCsvField(val, flattenNewlines, shouldNeutralize) {
    let s = cleanCellString(val, flattenNewlines);
    if (shouldNeutralize) s = neutralizeFormula(s);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function toCsv(headers, rows, options) {
    const opts = Object.assign({ includeBom: true, flattenNewlines: false, neutralizeFormulas: true }, options);
    const lines = [];
    if (headers && headers.length > 0) {
      lines.push(headers.map((h) => escapeCsvField(h, opts.flattenNewlines, false)).join(','));
    }
    for (const row of (rows || [])) {
      const cells = Array.isArray(row) ? row : (headers || []).map((h) => row[h]);
      lines.push(cells.map((c) => escapeCsvField(c, opts.flattenNewlines, opts.neutralizeFormulas)).join(','));
    }
    const content = lines.join('\r\n');
    return opts.includeBom ? '\uFEFF' + content : content;
  }

  function toTsv(headers, rows, options) {
    const opts = Object.assign({ flattenNewlines: true, neutralizeFormulas: true }, options);
    const lines = [];
    const sanitizeTsv = (v, isCell) => {
      const cleaned = cleanCellString(v, opts.flattenNewlines).replace(/\t/g, ' ');
      return (isCell && opts.neutralizeFormulas) ? neutralizeFormula(cleaned) : cleaned;
    };
    if (headers && headers.length > 0) {
      lines.push(headers.map((h) => sanitizeTsv(h, false)).join('\t'));
    }
    for (const row of (rows || [])) {
      const cells = Array.isArray(row) ? row : (headers || []).map((h) => row[h]);
      lines.push(cells.map((c) => sanitizeTsv(c, true)).join('\t'));
    }
    return lines.join('\n');
  }

  function toMarkdownTable(headers, rows) {
    const cols = (headers && headers.length > 0)
      ? headers
      : ((rows && rows[0] && Array.isArray(rows[0])) ? rows[0].map((_, i) => 'Col ' + (i + 1)) : []);
    if (cols.length === 0) return '';
    const escMd = (v) => cleanCellString(v, true).replace(/\|/g, '\\|');
    const headerLine = '| ' + cols.map(escMd).join(' | ') + ' |';
    const sepLine = '| ' + cols.map(() => '---').join(' | ') + ' |';
    const bodyLines = (rows || []).map((row) => {
      const cells = Array.isArray(row) ? row : cols.map((h) => row[h]);
      const padded = cols.map((_, idx) => escMd(cells[idx] ?? ''));
      return '| ' + padded.join(' | ') + ' |';
    });
    return [headerLine, sepLine].concat(bodyLines).join('\n');
  }

  function buildZipStore(entries) {
    const fileParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + name)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // Store (uncompressed)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      fileParts.push(localHeader, dataBytes);

      // Central directory header (46 bytes + name)
      const cdHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cdHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cdHeader.set(nameBytes, 46);

      centralParts.push(cdHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalSize = offset + cdSize + eocd.length;
    const out = new Uint8Array(totalSize);
    let pos = 0;
    for (const part of fileParts) {
      out.set(part, pos);
      pos += part.length;
    }
    for (const part of centralParts) {
      out.set(part, pos);
      pos += part.length;
    }
    out.set(eocd, pos);
    return out;
  }

  function sanitizeSheetName(name) {
    const cleaned = String(name || 'Sheet1')
      .replace(/[\\/*?:\[\]]/g, ' ')
      .trim()
      .slice(0, 31);
    return cleaned || 'Sheet1';
  }

  function buildWorksheetXml(headers, rows, options) {
    const opts = Object.assign({ preserveLeadingZeros: true, flattenNewlines: false }, options);
    const allRows = [];
    if (headers && headers.length > 0) {
      allRows.push({ isHeader: true, cells: headers });
    }
    for (const row of (rows || [])) {
      const cells = Array.isArray(row) ? row : (headers || []).map((h) => row[h]);
      allRows.push({ isHeader: false, cells });
    }

    const rowXmlParts = [];
    for (let r = 0; r < allRows.length; r++) {
      const rowNum = r + 1;
      const entry = allRows[r];
      const cellXml = [];
      for (let c = 0; c < entry.cells.length; c++) {
        const ref = colIndexToName(c) + rowNum;
        const raw = entry.cells[c];
        const styleAttr = entry.isHeader ? ' s="1"' : '';
        if (!entry.isHeader && opts.preserveLeadingZeros && isSafeNumericValue(raw)) {
          const numVal = typeof raw === 'number' ? raw : Number(String(raw).trim());
          cellXml.push(`<c r="${ref}"${styleAttr} t="n"><v>${numVal}</v></c>`);
        } else if (!entry.isHeader && !opts.preserveLeadingZeros && typeof raw === 'number' && Number.isFinite(raw)) {
          cellXml.push(`<c r="${ref}"${styleAttr} t="n"><v>${raw}</v></c>`);
        } else {
          const strVal = escapeXml(cleanCellString(raw, opts.flattenNewlines));
          cellXml.push(`<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${strVal}</t></is></c>`);
        }
      }
      rowXmlParts.push(`<row r="${rowNum}">${cellXml.join('')}</row>`);
    }

    return [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
      '<sheetData>',
      rowXmlParts.join(''),
      '</sheetData>',
      '</worksheet>'
    ].join('');
  }

  function toXlsxBytes(sheetName, headers, rows, options) {
    const safeName = escapeXml(sanitizeSheetName(sheetName));

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${safeName}" sheetId="1" r:id="rId1"/></sheets>` +
      '</workbook>';

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2">' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '</cellXfs>' +
      '</styleSheet>';

    const sheetXml = buildWorksheetXml(headers, rows, options);

    return buildZipStore([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
      { name: 'xl/styles.xml', data: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
    ]);
  }

  function downloadBlob(bytesOrText, filename, mimeType) {
    const blob = bytesOrText instanceof Uint8Array
      ? new Blob([bytesOrText], { type: mimeType || 'application/octet-stream' })
      : new Blob([String(bytesOrText)], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 500);
  }

  root.SharedExport = {
    toCsv,
    toTsv,
    toMarkdownTable,
    toXlsxBytes,
    downloadBlob,
    isSafeNumericValue,
    colIndexToName
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
