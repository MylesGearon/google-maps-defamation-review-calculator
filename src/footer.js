import { I18N } from './i18n.js';

const REPO_URL = 'https://github.com/mylesgearon/googleReviewCalculator';

const INFO_SVG = `
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
    <circle cx="6.5" cy="6.5" r="5.75" stroke="currentColor" stroke-width="1.25"/>
    <path d="M6.5 5.5v4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="6.5" cy="3.75" r=".75" fill="currentColor"/>
  </svg>`;

const GH_SVG = `
  <svg class="grc-gh-icon" viewBox="0 0 16 16" width="11" height="11" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 005.47 7.59c.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.07-2.7-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.83-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 014 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.83 1.28.83 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.19c0 .21.15.46.55.38A8 8 0 0016 8c0-4.42-3.58-8-8-8z"/>
  </svg>`;

/**
 * Markup for the unified footer used by both the reviews-tab widget
 * and the overview widget. Contains: share link, disclaimer (badge text +
 * info popover), GitHub icon link.
 */
export function footerHTML(locale) {
  const t = I18N[locale];
  return `
    <div class="grc-footer">
      <a href="#" class="grc-share" data-grc-share>${t.shareLink}</a>
      <a href="${REPO_URL}" class="grc-gh-link" target="_blank" rel="noopener" aria-label="GitHub">
        ${GH_SVG}
      </a>
      <span class="grc-disclaimer">
        <span class="grc-disclaimer-text">${t.badge}</span>
        <button class="grc-info-btn" type="button" aria-label="${t.badge}" tabindex="0">
          ${INFO_SVG}
          <div class="grc-popover grc-popover-right">${t.overviewInfo}</div>
        </button>
      </span>
    </div>
  `;
}
