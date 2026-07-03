// git.js — vault リポへの唯一の自動書込経路。force-push 禁止・push 前に pull --rebase。
import { execFile } from 'node:child_process';

function run(cwd, args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`git ${args.join(' ')} failed: ${stderr || err.message}`));
        return;
      }
      resolve(stdout.trim());
    });
  });
}

export async function pullRebase(vaultPath, remote, branch) {
  return run(vaultPath, ['pull', '--rebase', remote, branch]);
}

export async function addAll(vaultPath, pathspec) {
  return run(vaultPath, ['add', pathspec]);
}

export async function commit(vaultPath, message) {
  return run(vaultPath, ['commit', '-m', message]);
}

export async function push(vaultPath, remote, branch) {
  // force-push 禁止。通常 push のみ。
  return run(vaultPath, ['push', remote, branch]);
}

export async function hasChanges(vaultPath) {
  const status = await run(vaultPath, ['status', '--porcelain']);
  return status.length > 0;
}
