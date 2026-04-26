export const I18N = {
  en: {
    disclosureRe:
      /(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+to\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+reviews\s+removed\s+due\s+to\s+defamation/i,
    histogramRe: /^(\d)\s+stars?,\s*([\d,]+)\s+reviews?$/i,
    disclaimerRe: /Reviews\s+(?:are\s+automatically\s+processed|aren'?t\s+verified)/i,
    starsAriaRe: /\d+([.,])\d+\s*stars?/i,
    reviewsCountAriaRe: /\d[\d,. ]*\s*reviews?/i,
    reviewsTabAriaRe: /^Reviews\b/i,
    reviewsTabText: "Reviews",
    thousandsSep: ",",
    decimalSep: ".",
    locale: "en",
    eyebrow: '"Defamation" Adjusted Score (Unofficial)',
    heroCaption: "if removed reviews included",
    accordionLabel: "Adjust assumptions",
    removedPctLabel: 'removed for "defamation"',
    removedPctPopover: (lo, hi) =>
      `Google disclosed between ${lo} and ${hi} of reviews were removed.`,
    avgRemovedLabel: "Avg. of removed reviews",
    numRemovedLabel: "Number removed",
    rangePrefix: "Range:",
    badge: "Third-party · not from Google",
    shareLink: "Share this widget",
    avgRemovedPopover:
      "What average star rating would the removed reviews have had?",
    numRemovedPopover: (lo, hi) =>
      `Google disclosed ${lo}–${hi} reviews were removed.`,
    rangePopover: (lo, hi) =>
      `If reviews removed due to "defamation" were included, this restaurant could score ${lo}–${hi}.`,
    errorTitle: "Couldn't read the rating from this page",
    errorBody:
      "Google likely changed the page structure. Please report it so the extension can be fixed.",
    errorLink: "Report on GitHub →",
    resetLabel: "Reset",
    overviewAsOf: (date) => `as of ${date}`,
    overviewPlaceholderLink: "With removed reviews",
    overviewInfo:
      'This third-party extension estimates an adjusted rating that accounts for reviews removed for "defamation" complaints. Calculations may be inaccurate or out of date. Check for yourself.',
    officialBadge: "🎉 No reviews removed for 'defamation'",
  },
  de: {
    disclosureRe:
      /(\d+|eins|eine|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn)\s+bis\s+(\d+|eins|eine|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn)\s+Bewertungen\s+aufgrund\s+von\s+Beschwerden\s+wegen\s+Diffamierung/i,
    histogramRe: /^(\d)\s+Sterne?n?,\s*([\d.]+)\s+Rezensionen?$/i,
    disclaimerRe: /Rezensionen\s+werden\s+nicht\s+überprüft/i,
    starsAriaRe: /\d+([.,])\d+[\s\u00A0]*Sterne?/i,
    reviewsCountAriaRe: /\d[\d.,\s\u00A0]*Rezensionen?/i,
    reviewsTabAriaRe: /^Rezensionen\b/i,
    reviewsTabText: "Rezensionen",
    thousandsSep: ".",
    decimalSep: ",",
    locale: "de",
    eyebrow: 'Um „Diffamierung" angepasst (inoffiziell)',
    heroCaption: "mit entfernten Bewertungen",
    accordionLabel: "Annahmen anpassen",
    removedPctLabel: 'wegen „Diffamierung" entfernt',
    removedPctPopover: (lo, hi) =>
      `Laut Google wurden ${lo}–${hi} der Bewertungen entfernt.`,
    avgRemovedLabel: "Ø entfernt",
    numRemovedLabel: "Anzahl entfernt",
    rangePrefix: "Bereich:",
    badge: "Drittanbieter · nicht von Google",
    shareLink: "Teilen",
    avgRemovedPopover:
      "Welchen Schnitt hätten die entfernten Bewertungen?",
    numRemovedPopover: (lo, hi) =>
      `Laut Google wurden ${lo}–${hi} Bewertungen entfernt.`,
    rangePopover: (lo, hi) =>
      `Mit entfernten „Diffamierungs"-Bewertungen läge die Wertung bei ${lo}–${hi}.`,
    errorTitle: "Bewertung nicht lesbar",
    errorBody:
      "Google hat wohl die Seitenstruktur geändert. Bitte melden, damit es behoben werden kann.",
    errorLink: "Auf GitHub melden →",
    resetLabel: "Zurücksetzen",
    overviewAsOf: (date) => `Stand ${date}`,
    overviewPlaceholderLink: "Mit entfernten Rezensionen",
    overviewInfo:
      'Diese Drittanbieter-Erweiterung schätzt eine angepasste Bewertung, die wegen „Diffamierung" entfernte Rezensionen mitzählt. Berechnungen können ungenau oder veraltet sein. Bitte selbst prüfen.',
    officialBadge: "🎉 Keine Rezensionen wegen „Diffamierung“ entfernt",
  },
};

export function detectLocale(doc = document) {
  const lang = (doc.documentElement.lang || "").toLowerCase();
  if (lang.startsWith("de")) return "de";
  return "en";
}
