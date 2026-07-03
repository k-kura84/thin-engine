// guardrails.js — spec 参照材料 D の3ガードレール。削除しない・弱めない。
// 「止め方を決めてないループは、ただの請求書」＝停止条件を機構として持つ。

export class BudgetTracker {
  constructor(guardrails) {
    this.guardrails = guardrails;
    this.startedAt = Date.now();
    this.processedCount = 0;
  }

  timeLimitMs() {
    return this.guardrails.batchTimeLimitMinutes * 60 * 1000;
  }

  isTimeUp() {
    return Date.now() - this.startedAt >= this.timeLimitMs();
  }

  isItemLimitReached() {
    return this.processedCount >= this.guardrails.nightlyItemLimit;
  }

  recordProcessed() {
    this.processedCount += 1;
  }

  // 予算上限超過時: 残りは raw のまま翌晩繰り越し（消失させない）＝呼び出し側でループを break するだけでよい
  shouldStopBatch() {
    return this.isTimeUp() || this.isItemLimitReached();
  }
}

// 取得リトライ（fetchRetryMax）を持つ関数呼び出しラッパ
export async function withRetry(fn, maxRetry, label) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetry; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetry) continue;
    }
  }
  throw new Error(`${label}: リトライ上限(${maxRetry})超過 — ${lastErr && lastErr.message}`);
}

// 咀嚼↔検証往復（chewVerifyRoundsMax）と進捗差分判定
// verifyFn(result, prevResult) => { pass: boolean, improved: boolean }
export async function chewWithVerification({ chew, verify, maxRounds }) {
  let result = await chew(null);
  let prev = null;
  for (let round = 0; round < maxRounds; round++) {
    const verdict = await verify(result, prev);
    if (verdict.pass) return { result, needsHuman: false };
    if (prev && !verdict.improved) {
      // 進捗差分ガードレール: 実質改善なしなら回数が残っていても停止し、その時点の結果で staged
      return { result, needsHuman: false, note: '進捗差分ガードレールで早期打ち切り（改善なし）' };
    }
    prev = result;
    result = await chew(result);
  }
  // イテレーション上限超過
  return { result, needsHuman: true, reason: `咀嚼↔検証の往復上限(${maxRounds})超過` };
}
