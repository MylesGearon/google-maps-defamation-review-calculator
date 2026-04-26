import { tick } from './inject.js';
import { tickOverview } from './overview.js';
import { createStorage } from './storage.js';

const DEBOUNCE_MS = 150;
let timer = null;
let storage = null;
let lastOverviewIdentity = null;

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    tick(document, storage, lastOverviewIdentity).catch((e) => console.warn('[grc]', e));
    try {
      tickOverview(document, storage, (identity) => {
        lastOverviewIdentity = identity;
      });
    } catch (e) { console.warn('[grc]', e); }
  }, DEBOUNCE_MS);
}

async function init() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    try {
      storage = await createStorage(chrome.storage.local);
    } catch (e) {
      console.warn('[grc] storage init failed', e);
      storage = null;
    }
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  schedule();
}

init();
