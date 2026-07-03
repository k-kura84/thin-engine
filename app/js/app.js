// app.js — 最小ルータ。3タブ（投入／処理／設定）のみ。面の選択自体を増やさない（charter 整合）。
import { renderCapture } from './capture.js';
import { renderProcess } from './process.js';
import { renderSettings } from './settings.js';
import { flushQueue, watchOnline } from './sync.js';

const routes = {
  capture: renderCapture,
  process: renderProcess,
  settings: renderSettings,
};

function currentRoute() {
  const hash = window.location.hash.replace('#/', '');
  return routes[hash] ? hash : 'capture';
}

function render() {
  const root = document.getElementById('app-root');
  const route = currentRoute();
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.route === route);
  });
  routes[route](root);
}

window.addEventListener('hashchange', render);
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    window.location.hash = `#/${btn.dataset.route}`;
  });
});

watchOnline(() => flushQueue());
if (navigator.onLine) flushQueue();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
