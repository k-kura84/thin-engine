// youtube.js — YouTube 字幕取得。constraints 厳守：素の HTTP（timedtext 等）はトークン要求で不可のため使わない。
// ヘッドレス Chromium（Playwright）で watch ページを開き、文字起こしパネルの DOM から読む経路のみを実装する。

export async function getYoutubeTranscript(url, { chromium }) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const title = await page.title();
    let channel = '';
    try {
      channel = await page.locator('ytd-channel-name a').first().innerText({ timeout: 5000 });
    } catch {
      /* channel 取得失敗は致命的ではない */
    }
    let duration = '';
    try {
      duration = await page.locator('.ytp-time-duration').first().innerText({ timeout: 5000 });
    } catch {
      /* 動画未再生時は取れないことがある */
    }

    // 「…」メニュー→「文字起こしを表示」を開く。UI 文言が変わりうるため複数セレクタを試す。
    const moreButton = page.locator('button[aria-label="その他の操作"], button[aria-label="More actions"]').first();
    await moreButton.click({ timeout: 10000 }).catch(() => {});
    const transcriptMenuItem = page
      .locator('tp-yt-paper-item, ytd-menu-service-item-renderer')
      .filter({ hasText: /文字起こし|Show transcript|Transcript/i })
      .first();
    await transcriptMenuItem.click({ timeout: 10000 }).catch(() => {});

    await page.waitForSelector('ytd-transcript-segment-renderer', { timeout: 15000 });
    const segments = await page.locator('ytd-transcript-segment-renderer').allInnerTexts();
    const transcript = segments.map((s) => s.replace(/\n+/g, ' ').trim()).join('\n');

    if (!transcript || transcript.trim().length < 20) {
      throw new Error('文字起こしパネルから本文を取得できなかった（非公開/字幕なし/UI変更の可能性）');
    }

    return { title, channel, duration, text: transcript };
  } finally {
    await browser.close();
  }
}
