import { I18N } from './i18n.js';

export function adjusted(sumAccepted, numAccepted, avgRemoved, numRemoved) {
  return (sumAccepted + avgRemoved * numRemoved) / (numAccepted + numRemoved);
}

export function bounds(sumAccepted, numAccepted, numRemovedHi) {
  const min = (sumAccepted + 1 * numRemovedHi) / (numAccepted + numRemovedHi);
  const max = (sumAccepted + 5 * numRemovedHi) / (numAccepted + numRemovedHi);
  return { min, max };
}

export function format(n, locale, decimals = 2) {
  const sep = I18N[locale].decimalSep;
  const fixed = n.toFixed(decimals);
  return sep === ',' ? fixed.replace('.', ',') : fixed;
}
