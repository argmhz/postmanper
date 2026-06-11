'use strict';

const vscode = require('vscode');

class ResponsePanel {
  constructor() {
    this.panel = null;
  }

  /**
   * @param {import('./httpRunner').RunResult} result
   */
  show(result) {
    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        'httpProjectRunner.response',
        'HTTP Response',
        vscode.ViewColumn.Beside,
        {
          enableFindWidget: true
        }
      );
      this.panel.onDidDispose(() => {
        this.panel = null;
      });
    }
    this.panel.title = `${result.method} ${result.status}`;
    this.panel.webview.html = getHtml(result);
    this.panel.reveal(vscode.ViewColumn.Beside, true);
  }
}

/**
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * @param {import('./httpRunner').RunResult} result
 * @returns {string}
 */
function getHtml(result) {
  const headers = Object.entries(result.headers)
    .map(([key, value]) => `<tr><th>${escapeHtml(key)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join('');

  return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <style>
        :root {
          color-scheme: light dark;
          --bg: #0f172a;
          --surface: #111827;
          --surface-alt: #1f2937;
          --text: #e5e7eb;
          --muted: #94a3b8;
          --accent: #22c55e;
          --border: #334155;
        }
        body {
          margin: 0;
          padding: 24px;
          background: linear-gradient(180deg, #020617, #111827);
          color: var(--text);
          font-family: Consolas, Monaco, monospace;
        }
        .card {
          border: 1px solid var(--border);
          background: rgba(15, 23, 42, 0.85);
          border-radius: 14px;
          padding: 16px 18px;
          margin-bottom: 18px;
          backdrop-filter: blur(10px);
        }
        .meta {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 8px;
        }
        .pill {
          display: inline-block;
          padding: 4px 10px;
          border-radius: 999px;
          background: #052e16;
          color: #bbf7d0;
        }
        .url {
          color: #93c5fd;
          word-break: break-all;
        }
        table {
          width: 100%;
          border-collapse: collapse;
        }
        th,
        td {
          text-align: left;
          border-bottom: 1px solid var(--border);
          padding: 8px 0;
          vertical-align: top;
        }
        th {
          color: var(--muted);
          width: 28%;
        }
        pre {
          margin: 0;
          white-space: pre-wrap;
          word-break: break-word;
        }
      </style>
    </head>
    <body>
      <section class="card">
        <div class="meta">
          <span class="pill">${escapeHtml(String(result.status))} ${escapeHtml(result.statusText)}</span>
          <span>${escapeHtml(result.method)}</span>
        </div>
        <div class="url">${escapeHtml(result.url)}</div>
      </section>
      <section class="card">
        <h2>Headers</h2>
        <table>${headers}</table>
      </section>
      <section class="card">
        <h2>Body</h2>
        <pre>${escapeHtml(result.body)}</pre>
      </section>
    </body>
  </html>`;
}

module.exports = {
  ResponsePanel
};
