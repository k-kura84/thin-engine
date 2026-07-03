// pdf.js — PDF テキスト抽出。URL の場合は取得してから抽出する。
import pdfParse from 'pdf-parse';

export async function getPdfText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const data = await pdfParse(buf);
  return { title: data.info && data.info.Title ? data.info.Title : '', text: data.text.trim() };
}
