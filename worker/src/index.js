#!/usr/bin/env node
// index.js — 醸成バッチ本体（spec 参照材料 B の処理ループ）。
// 唯一の git 書込者。夜間 Task Scheduler から `npm start`（= node src/index.js）で起動する想定。

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { parseFrontmatter } from './frontmatter.js';
import { writeStaged, writeNeedsHuman } from './cardWriter.js';
import { BudgetTracker, withRetry, chewWithVerification } from './guardrails.js';
import { pullRebase, addAll, commit, push, hasChanges } from './git.js';
import { callClaude, extractJson } from './llm.js';
import { getArticle } from './adapters/article.js';
import { getYoutubeTranscript } from './adapters/youtube.js';
import { getPdfText } from './adapters/pdf.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function log(cfg, msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    fs.mkdirSync(cfg.logDir, { recursive: true });
    fs.appendFileSync(path.join(cfg.logDir, 'worker.log'), line + '\n');
  } catch {
    /* ログ書込失敗は致命的にしない */
  }
}

function detectUrlKind(url) {
  if (/youtube\.com\/watch|youtu\.be\//.test(url)) return 'youtube';
  if (/\.pdf($|\?)/i.test(url)) return 'pdf';
  return 'article';
}

async function fetchSource(cfg, frontmatter, guardrails) {
  if (frontmatter.source === 'url') {
    const url = frontmatter.url;
    const kind = detectUrlKind(url);
    if (kind === 'youtube') {
      // playwright は必要時のみ動的 import（article の HTTP 一次経路を軽く保つ）
      const { chromium } = await import('playwright');
      const data = await withRetry(() => getYoutubeTranscript(url, { chromium }), guardrails.fetchRetryMax, 'youtube取得');
      return { kind, ...data };
    }
    if (kind === 'pdf') {
      const data = await withRetry(() => getPdfText(url), guardrails.fetchRetryMax, 'pdf取得');
      return { kind, ...data };
    }
    const { chromium } = await import('playwright');
    const data = await withRetry(
      () => getArticle(url, { browserFactory: () => chromium.launch() }),
      guardrails.fetchRetryMax,
      '記事取得'
    );
    return { kind, ...data };
  }
  // text: 取得なし。本文がそのままソース
  return { kind: 'text', title: '', text: frontmatter.__body || '' };
}

function buildChewPrompt(frontmatter, source, prevResult, verifyFeedback) {
  const isUrl = frontmatter.source === 'url';
  const base = `以下の${isUrl ? '取得済みコンテンツ' : 'テキスト投入'}を咀嚼し、厳密に次の JSON 形式だけを出力してください（前後に説明文を付けない）。

{
  "title": "タイトル${isUrl ? '（動画ならチャンネル名・長さも含めて簡潔に）' : ''}",
  "oneLiner": "一言：なぜ見る/読む価値があるか",
  "summary3": "3行要約（改行区切り3行程度）",
  "outline": "骨子（論点マップ・箇条書き可）",
  "destination": { "kind": "project|board|seed_only", "target": "最有力PJ名 or Backlog or (該当なし)", "reason": "一次判定の理由1行" }${
    frontmatter.source === 'text'
      ? ',\n  "textKind": "task|seed|question|reflection|memo",\n  "splitSuggestion": "複数事項が混在している場合の分割提案（なければ空文字）"'
      : ''
  }
}

人間が付けた弱いヒント: memo="${frontmatter.memo || ''}" tags=${JSON.stringify(frontmatter.tags || [])}${
    frontmatter.kind_hint ? ` kind_hint="${frontmatter.kind_hint}"` : ''
  }

--- コンテンツ本文 ---
${(source.text || '').slice(0, 12000)}
${prevResult ? `\n--- 前回の出力（検証NGにつき改善して再出力）---\n${JSON.stringify(prevResult)}\n改善指示: ${verifyFeedback || ''}` : ''}
`;
  return base;
}

function verifyChewResult(result) {
  const requiredKeys = ['title', 'oneLiner', 'summary3', 'outline', 'destination'];
  const missing = requiredKeys.filter((k) => !result || !result[k]);
  if (missing.length > 0) {
    return { pass: false, improved: false, feedback: `必須項目が欠落: ${missing.join(', ')}` };
  }
  return { pass: true };
}

async function chewOne(cfg, frontmatter, source, guardrails) {
  let feedback = '';
  const outcome = await chewWithVerification({
    chew: async (prev) => {
      const prompt = buildChewPrompt(frontmatter, source, prev, feedback);
      const stdout = await callClaude(cfg, prompt, { maxTurns: guardrails.claudeMaxTurns });
      return extractJson(stdout);
    },
    verify: async (result) => {
      const v = verifyChewResult(result);
      feedback = v.feedback || '';
      return v;
    },
    maxRounds: guardrails.chewVerifyRoundsMax,
  });
  return outcome;
}

async function processFile(cfg, filePath, guardrails) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const { frontmatter, body } = parseFrontmatter(raw);
  frontmatter.__body = body;

  try {
    const source = await fetchSource(cfg, frontmatter, guardrails);
    const outcome = await chewOne(cfg, frontmatter, source, guardrails);

    if (outcome.needsHuman) {
      fs.writeFileSync(filePath, writeNeedsHuman(raw, outcome.reason));
      return { status: 'needs_human', reason: outcome.reason };
    }
    fs.writeFileSync(filePath, writeStaged(raw, outcome.result));
    return { status: 'staged', note: outcome.note };
  } catch (err) {
    fs.writeFileSync(filePath, writeNeedsHuman(raw, `処理中エラー: ${err.message}`));
    return { status: 'needs_human', reason: err.message };
  }
}

async function main() {
  const cfg = loadConfig();
  const inboxAbs = path.join(cfg.vaultPath, cfg.inboxDir);
  log(cfg, `醸成バッチ開始。inbox=${inboxAbs}`);

  if (!fs.existsSync(inboxAbs)) {
    log(cfg, 'inbox ディレクトリが存在しません。何もせず終了。');
    return;
  }

  // 単一書込者としてバッチ開始前に最新化（pull --rebase）
  try {
    await pullRebase(cfg.vaultPath, cfg.gitRemote, cfg.gitBranch);
  } catch (err) {
    log(cfg, `pull --rebase 失敗（続行はするが要確認）: ${err.message}`);
  }

  const files = fs
    .readdirSync(inboxAbs)
    .filter((f) => f.endsWith('.md'))
    .map((f) => path.join(inboxAbs, f));

  const rawFiles = files.filter((f) => {
    const { frontmatter } = parseFrontmatter(fs.readFileSync(f, 'utf-8'));
    return frontmatter.status === 'raw';
  });

  log(cfg, `raw ファイル ${rawFiles.length} 件検出`);

  const budget = new BudgetTracker(cfg.guardrails);
  let stagedCount = 0;
  let needsHumanCount = 0;

  for (const filePath of rawFiles) {
    if (budget.shouldStopBatch()) {
      log(cfg, '予算上限（時間 or 件数）到達。残りは raw のまま翌晩へ繰り越し。');
      break;
    }
    log(cfg, `処理開始: ${path.basename(filePath)}`);
    const result = await processFile(cfg, filePath, cfg.guardrails);
    budget.recordProcessed();
    if (result.status === 'staged') stagedCount += 1;
    else needsHumanCount += 1;
    log(cfg, `処理終了: ${path.basename(filePath)} -> ${result.status}${result.reason ? ' (' + result.reason + ')' : ''}`);
  }

  if (await hasChanges(cfg.vaultPath)) {
    await addAll(cfg.vaultPath, cfg.inboxDir);
    await commit(cfg.vaultPath, `worker: 醸成バッチ ${stagedCount}件staged ${needsHumanCount}件needs_human`);
    try {
      await pullRebase(cfg.vaultPath, cfg.gitRemote, cfg.gitBranch);
      await push(cfg.vaultPath, cfg.gitRemote, cfg.gitBranch);
      log(cfg, `push 完了。staged=${stagedCount} needs_human=${needsHumanCount}`);
    } catch (err) {
      log(cfg, `push 失敗（コミットはローカルに残っている・要手動対応）: ${err.message}`);
    }
  } else {
    log(cfg, '変更なし。コミットなし。');
  }

  log(cfg, '醸成バッチ終了。');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
