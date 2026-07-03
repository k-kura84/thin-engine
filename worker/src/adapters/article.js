// article.js — 記事取得。既定=HTTP＋本文抽出（Readability）。失敗時のみ Playwright フォールバック（重い経路は最後の手段）。
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';

async function fetchHttp(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (thin-engine worker; +https://github.com/k-kura84/thin-engine)' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function extract(html, url) {
  const dom = new JSDOM(html, { url });
  const reader = new Readability(dom.window.document);
  const article = reader.parse();
  if (!article || !article.textContent || article.textContent.trim().length < 40) {
    throw new Error('本文抽出に失敗（Readability の結果が薄すぎる）');
  }
  return { title: article.title, text: article.textContent.trim() };
}

async function fetchViaBrowser(url, browserFactory) {
  const browser = await browserFactory();
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    const html = await page.content();
    return extract(html, url);
  } finally {
    await browser.close();
  }
}

// browserFactory: () => Promise<PlaywrightBrowser>（呼び出し側が chromium.launch を渡す。フォールバック時のみ起動）
export async function getArticle(url, { browserFactory } = {}) {
  try {
    const html = await fetchHttp(url);
    return extract(html, url);
  } catch (err) {
    if (!browserFactory) throw err;
    return fetchViaBrowser(url, browserFactory);
  }
}
