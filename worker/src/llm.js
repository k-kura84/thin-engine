// llm.js — LLM は生成のみ（constraints 厳守）。claude -p（非対話）に咀嚼プロンプトを渡し JSON を受け取るだけ。
// ファイル書込・git 操作はここでは一切行わない（呼び出し側の決定論的コードが行う）。
//
// プロンプト本文（キャプチャ由来の信頼できない外部テキスト）は argv ではなく stdin で渡す。
// Windows では claude が claude.cmd の shim のため shell:true が必須（PATHEXT解決は cmd.exe のみが行う）だが、
// shell:true の下で argv は単純結合されるだけでエスケープされない（Node の仕様）。
// argv に渡すのは固定値（-p 等の既知フラグ・モデル名・数値）のみとし、本文は stdin に流すことで
// シェルインジェクションのリスクを避ける。
import { spawn } from 'node:child_process';

export function callClaude(cfg, prompt, { maxTurns } = {}) {
  const args = ['-p', '--output-format', 'json'];
  if (cfg.claudeModel) args.push('--model', cfg.claudeModel);
  const turns = maxTurns || cfg.guardrails.claudeMaxTurns;
  if (turns) args.push('--max-turns', String(turns));

  return new Promise((resolve, reject) => {
    const child = spawn(cfg.claudeCommand, args, { shell: true, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('claude -p failed: timeout'));
    }, 5 * 60 * 1000);

    child.stdout.on('data', (d) => {
      stdout += d;
    });
    child.stderr.on('data', (d) => {
      stderr += d;
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`claude -p failed: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`claude -p failed: ${stderr || `exit code ${code}`}`));
        return;
      }
      resolve(stdout);
    });

    child.stdin.write(prompt);
    child.stdin.end();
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
