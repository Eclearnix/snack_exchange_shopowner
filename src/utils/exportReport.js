const escapeCsvCell = (value) => {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const triggerBlobDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export function downloadCsvReport({ filename, headers, rows }) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${filename}.csv`);
}

export function downloadExcelReport({ filename, title, subtitle = '', headers, rows }) {
  const generatedAt = new Date().toLocaleString('en-IN');
  const headCells = headers
    .map(
      (h) =>
        `<th style="background:#047857;color:#ffffff;font-weight:700;padding:8px 10px;border:1px solid #cbd5e1;text-align:left;">${escapeHtml(h)}</th>`
    )
    .join('');

  const bodyRows = rows
    .map(
      (row, idx) =>
        `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">${row
          .map(
            (cell) =>
              `<td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:left;">${escapeHtml(cell)}</td>`
          )
          .join('')}</tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
</head>
<body style="font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
  <h2 style="margin:0 0 4px 0;color:#047857;">Snack Exchange - ${escapeHtml(title)}</h2>
  ${subtitle ? `<p style="margin:0 0 4px 0;color:#475569;font-size:12px;">${escapeHtml(subtitle)}</p>` : ''}
  <p style="margin:0 0 12px 0;color:#64748b;font-size:11px;">Generated: ${escapeHtml(generatedAt)}</p>
  <table style="border-collapse:collapse;width:100%;font-size:12px;">
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob([`\uFEFF${html}`], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerBlobDownload(blob, `${filename}.xls`);
}

export function downloadPdfReport({ title, subtitle = '', summaryCards = [], headers, rows }) {
  const generatedAt = new Date().toLocaleString('en-IN');

  const cardsHtml = summaryCards.length
    ? `<div class="cards">${summaryCards
        .map(
          (c) => `
          <div class="card">
            <div class="card-label">${escapeHtml(c.label)}</div>
            <div class="card-value" style="color:${escapeHtml(c.color || '#0F172A')};">${escapeHtml(c.value)}</div>
          </div>`
        )
        .join('')}</div>`
    : '';

  const headCells = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => {
            const text = String(cell ?? '');
            if (text.toUpperCase() === 'OUT OF STOCK') {
              return `<td><span class="badge badge-red">${escapeHtml(text)}</span></td>`;
            }
            if (text.toUpperCase() === 'LOW STOCK') {
              return `<td><span class="badge badge-amber">${escapeHtml(text)}</span></td>`;
            }
            return `<td>${escapeHtml(text)}</td>`;
          })
          .join('')}</tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Snack Exchange - ${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
  .header { border-bottom: 2px solid #047857; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
  .brand { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #047857; }
  h1 { font-size: 20px; margin: 2px 0 4px 0; color: #0f172a; }
  .sub { font-size: 12px; color: #475569; margin: 0; }
  .meta { font-size: 11px; color: #64748b; text-align: right; }
  .cards { display: flex; gap: 10px; margin-bottom: 14px; }
  .card { flex: 1; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
  .card-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #475569; }
  .card-value { font-size: 18px; font-weight: 800; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th { background: #047857; color: #ffffff; font-weight: 700; text-align: left; padding: 8px 10px; border: 1px solid #047857; }
  td { padding: 7px 10px; border: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
  .badge-red { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
  .badge-amber { background: #fffbeb; color: #d97706; border: 1px solid #fde68a; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Snack Exchange</div>
      <h1>${escapeHtml(title)}</h1>
      ${subtitle ? `<p class="sub">${escapeHtml(subtitle)}</p>` : ''}
    </div>
    <div class="meta">Generated: ${escapeHtml(generatedAt)}</div>
  </div>
  ${cardsHtml}
  <table>
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  };

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      cleanup();
    }
  }, 250);
}
