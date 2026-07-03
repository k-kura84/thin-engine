// llm.js — LLM は生成のみ（constraints 厳守）。claude -p（非対話）に咀嚼プロンプトを渡し JSON を受け取るだけ。
// ファイル書込・git 操作はここでは一切行わない（呼び出し側の決定論的コードが行う）。
import { execFile } from 'node:child_process';

export function callClaude(cfg, prompt, { maxTurns } = {}) {
  const args = ['-p', prompt, '--output-format', 'json'];
  if (cfg.claudeModel) args.push('--model', cfg.claudeModel);
  const turns = maxTurns || cfg.guardrails.claudeMaxTurns;
  if (turns) args.push('--max-turns', String(turns));

  return new Promise((resolve, reject) => {
    execFile(
      cfg.claudeCommand,
      args,
      { maxBuffer: 20 * 1024 * 1024, timeout: 5 * 60 * 1000 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(`claude -p failed: ${stderr || err.message}`));
          return;
        }
        resolve(stdout);
      }
    );
  });
}

// claude -p --output-format json の出力（メタ情報込み）から result 本文の JSON を抜き出す。
// 素の JSON でも、result フィールドに JSON 文字列がネストしていても対応する。
export function extractJson(stdout) {
  let outer;
  try {
    outer = JSON.parse(stdout);
  } catch {
    outer = null;
  }
  const candidate = outer && typeof outer === 'object' && 'result' in outer ? outer.result : stdout;
  const text = typeof candidate === 'string' ? candidate : JSON.stringify(candidate);
  const match = text.match(/\{[\s\S]*\}/);
  const jsonText = match ? match[0] : text;
  return JSON.parse(jsonText);
}
