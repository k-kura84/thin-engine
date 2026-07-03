// frontmatter.js — capture md の frontmatter を読み書きする。
// docs/js/capturemd.js と同じ固定フォーマット専用の素朴パーサ（フル YAML ライブラリは入れない＝差し引きの原則）。

export function parseFrontmatter(md) {
  const normalized = md.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { frontmatter: {}, body: normalized };
  const [, fmText, body] = match;
  const frontmatter = {};
  fmText.split('\n').forEach((line) => {
    const m = line.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!m) return;
    const [, key, rawVal] = m;
    let val = rawVal.trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      frontmatter[key] = inner ? inner.split(',').map((s) => s.trim().replace(/^"|"$/g, '')) : [];
    } else if (val.startsWith('"') && val.endsWith('"')) {
      frontmatter[key] = val.slice(1, -1);
    } else {
      frontmatter[key] = val;
    }
  });
  return { frontmatter, body };
}

function yamlValue(v) {
  if (Array.isArray(v)) return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
  if (v === undefined || v === null) return '';
  return String(v);
}

export function stringifyFrontmatter(frontmatter, body) {
  const keys = Object.keys(frontmatter);
  const lines = ['---'];
  keys.forEach((k) => {
    const v = frontmatter[k];
    if (v === undefined) return;
    if (typeof v === 'string' && /[:#]/.test(v) && !v.startsWith('[')) {
      lines.push(`${k}: ${JSON.stringify(v)}`);
    } else {
      lines.push(`${k}: ${yamlValue(v)}`);
    }
  });
  lines.push('---');
  return lines.join('\n') + '\n' + (body ? body.replace(/^\n+/, '') + '\n' : '');
}
