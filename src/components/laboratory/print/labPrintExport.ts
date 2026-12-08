import { triggerBlobDownload } from '../../../utils/excel/commonExcel';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function collectDocumentStylesForPrint(): string {
  if (typeof document === 'undefined' || !document.styleSheets) return '';
  const chunks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      if (!rules) continue;
      for (const rule of Array.from(rules)) {
        const text = rule.cssText || '';
        // Skip global A3 landscape @page rule or modal-hiding rules from index.css
        if (text.includes('A3 landscape') || text.includes('lab-printing-')) continue;
        chunks.push(text);
      }
    } catch {
      // Cross-origin stylesheet (e.g. Google Fonts) — safe to skip
    }
  }
  return chunks.join('\n');
}

export function buildStandaloneFormGHtml(params: {
  sheetHtml: string;
  title: string;
  extraStyles?: string;
}): string {
  const { sheetHtml, title, extraStyles = collectDocumentStylesForPrint() } = params;
  const safeTitle = escapeHtml(title);

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
${extraStyles}
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #000000;
      font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif;
    }
    .standalone-toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 20px;
      background: #ffffff;
      border-bottom: 1px solid #cbd5e1;
      font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .standalone-toolbar-title {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
    }
    .standalone-print-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 16px;
      border: 0;
      border-radius: 8px;
      background: #1e3799;
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .standalone-print-btn:hover {
      background: #15276e;
    }
    .standalone-stage {
      padding: 20px;
    }
    .lab-print-sheet {
      width: 210mm;
      max-width: 210mm;
      margin: 0 auto;
      padding: 10mm 8mm 10mm 14mm;
      background: #ffffff;
      box-sizing: border-box;
      font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
      font-variant-numeric: tabular-nums;
      word-break: normal;
      overflow-wrap: break-word;
      hyphens: none;
    }
    .lab-print-sheet * {
      font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
      font-variant-numeric: tabular-nums;
      word-break: normal;
      overflow-wrap: break-word;
      hyphens: none;
    }
    @media print {
      @page {
        size: A4 portrait;
        margin: 0;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .standalone-toolbar {
        display: none !important;
      }
      .standalone-stage {
        padding: 0 !important;
        margin: 0 !important;
      }
      .lab-print-sheet {
        width: 210mm !important;
        max-width: 210mm !important;
        min-height: 0 !important;
        height: auto !important;
        margin: 0 !important;
        padding: 10mm 8mm 10mm 14mm !important;
        box-shadow: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="standalone-toolbar">
    <div class="standalone-toolbar-title">${safeTitle}</div>
    <button type="button" class="standalone-print-btn" onclick="window.print()">Печать бланка</button>
  </div>
  <div class="standalone-stage">
    ${sheetHtml}
  </div>
</body>
</html>`;
}

export function downloadFormGHtml(params: {
  sheetHtml: string;
  title: string;
  method: string;
  reportNumber: string;
  jointNumber: string;
}): void {
  const html = buildStandaloneFormGHtml({
    sheetHtml: params.sheetHtml,
    title: params.title,
  });
  const sanitize = (v: string) =>
    String(v || 'bn')
      .trim()
      .replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
  const filename = `ZAYCHICK_Forma_G_${sanitize(params.method)}_${sanitize(params.reportNumber)}_st_${sanitize(params.jointNumber)}.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, filename);
}
