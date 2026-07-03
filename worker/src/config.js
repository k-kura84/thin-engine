// config.js — 設定ファイルの読み込み。vault のローカルパス・モデル・ガードレール上限値はここで受ける（ハードコードしない）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.resolve(__dirname, '..', 'config.json');
const EXAMPLE_PATH = path.resolve(__dirname, '..', 'config.example.json');

export function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(
      `config.json が見つかりません。${EXAMPLE_PATH} をコピーして worker/config.json を作成してください。`
    );
  }
  const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
  const cfg = JSON.parse(raw);
  if (!cfg.vaultPath || !fs.existsSync(cfg.vaultPath)) {
    throw new Error(`vaultPath が不正、または存在しません: ${cfg.vaultPath}`);
  }
  cfg.inboxDir = cfg.inboxDir || 'flow/inbox';
  cfg.gitRemote = cfg.gitRemote || 'origin';
  cfg.gitBranch = cfg.gitBranch || 'main';
  cfg.claudeCommand = cfg.claudeCommand || 'claude';
  cfg.guardrails = {
    fetchRetryMax: 2,
    chewVerifyRoundsMax: 2,
    nightlyItemLimit: 10,
    batchTimeLimitMinutes: 30,
    claudeMaxTurns: 6,
    ...(cfg.guardrails || {}),
  };
  cfg.logDir = cfg.logDir || './logs';
  return cfg;
}
