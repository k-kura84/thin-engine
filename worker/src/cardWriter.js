// cardWriter.js — 咀嚼結果を spec 参照材料 C のカード項目見出しに整形し、frontmatter を status: staged に書き戻す。
import { parseFrontmatter, stringifyFrontmatter } from './frontmatter.js';

function section(heading, content) {
  if (!content) return '';
  return `## ${heading}\n${content}\n\n`;
}

// chewResult: { title, oneLiner, summary3, outline, destination: { kind, target, reason }, textKind?, splitSuggestion? }
export function buildStagedBody(originalFrontmatter, chewResult) {
  const memoTagsLines = [];
  if (originalFrontmatter.memo) memoTagsLines.push(`メモ: ${originalFrontmatter.memo}`);
  const tags = originalFrontmatter.tags || [];
  if (tags.length) memoTagsLines.push(`タグ: ${tags.join(', ')}`);
  const memoTags = memoTagsLines.join('\n') || '(なし)';

  const destinationText = chewResult.destination
    ? `${chewResult.destination.kind}: ${chewResult.destination.target || '(未指定)'}\n理由: ${chewResult.destination.reason || ''}`
    : '(判定なし)';

  let body = '';
  body += section('タイトル', chewResult.title);
  body += section('一言', chewResult.oneLiner);
  body += section('3行要約', chewResult.summary3);
  body += section('骨子', chewResult.outline);
  body += section('投入メモ・タグ', memoTags);
  body += section('AIの見立て', destinationText);
  if (originalFrontmatter.source === 'text') {
    const textKindText = [
      chewResult.textKind ? `種別推定: ${chewResult.textKind}` : '',
      chewResult.splitSuggestion ? `分割見立て: ${chewResult.splitSuggestion}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    body += section('種別推定・分割見立て', textKindText);
  }
  return body.trim() + '\n';
}

export function writeStaged(md, chewResult) {
  const { frontmatter } = parseFrontmatter(md);
  const newFm = {
    ...frontmatter,
    status: 'staged',
    staged: new Date().toISOString(),
  };
  const body = buildStagedBody(frontmatter, chewResult);
  return stringifyFrontmatter(newFm, body);
}

export function writeNeedsHuman(md, reason) {
  const { frontmatter, body } = parseFrontmatter(md);
  const newFm = {
    ...frontmatter,
    status: 'needs_human',
    needs_human_reason: reason,
    needs_human_at: new Date().toISOString(),
  };
  return stringifyFrontmatter(newFm, body);
}
