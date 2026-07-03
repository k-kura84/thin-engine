// capturemd.js — spec 参照材料 A の capture md フォーマットを組み立て/読み取る。
// 意図的にフルYAMLパーサは使わない（このアプリが書く形は固定・単純なので手書きパースで足りる。依存を増やさない＝差し引きの原則）。

function pad(n) {
  return String(n).padStart(2, '0');
}

export function nowIso() {
  return new Date().toISOString();
}

export function slugify(input) {
  return (input || '')
    .toString()
    .trim()
    .toLowerCase()
    .replace(/https?:\/\//, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'item';
}

export function urlDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'url';
  }
}

export function buildFilename(date, source, textOrUrl) {
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const base = source === 'url' ? urlDomain(textOrUrl) : slugify(textOrUrl);
  return `${y}-${m}-${d}-${hh}${mm}-${base}.md`;
}

function yamlList(arr) {
  if (!arr || arr.length === 0) return '[]';
  return `[${arr.map((t) => JSON.stringify(t)).join(', ')}]`;
}

// entry: { source, url?, memo?, tags?, kindHint?, text? }
export function buildCaptureMd(entry) {
  const captured = entry.captured || nowIso();
  const lines = ['---', 'type: capture', `source: ${entry.source}`];
  if (entry.source === 'url') {
    lines.push(`url: ${entry.url}`);
  }
  lines.push(`memo: ${entry.memo ? JSON.stringify(entry.memo) : ''}`);
  lines.push(`tags: ${yamlList(entry.tags || [])}`);
  if (entry.source === 'text') {
    lines.push(`kind_hint: ${entry.kindHint || ''}`);
  }
  lines.push(`captured: ${captured}`);
  lines.push('status: raw');
  lines.push('---');
  if (entry.source === 'text' && entry.text) {
    lines.push(entry.text);
  }
  return lines.join('\n') + '\n';
}

// 素朴な frontmatter パーサ（このアプリ/workerが書く固定フォーマット専用）
export function parseFrontmatter(md) {
  const match = md.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { frontmatter: {}, body: md };
  const [, fmText, body] = match;
  const frontmatter = {};
  fmText.split('\n').forEach((line) => {
    const m = line.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!m) return;
    const [, key, rawVal] = m;
    let val = rawVal.trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      frontmatter[key] = inner
        ? inner.split(',').map((s) => s.trim().replace(/^"|"$/g, ''))
        : [];
    } else if (val.startsWith('"') && val.endsWith('"')) {
      frontmatter[key] = val.slice(1, -1);
    } else {
      frontmatter[key] = val;
    }
  });
  return { frontmatter, body };
}

// staged カードの本文（見出し区切り）を { タイトル, 一言, ... } に分解
export function parseCardSections(body) {
  const sections = {};
  const parts = body.split(/^##\s+/m).slice(1);
  parts.forEach((part) => {
    const nl = part.indexOf('\n');
    const heading = (nl === -1 ? part : part.slice(0, nl)).trim();
    const content = (nl === -1 ? '' : part.slice(nl + 1)).trim();
    sections[heading] = content;
  });
  return sections;
}
