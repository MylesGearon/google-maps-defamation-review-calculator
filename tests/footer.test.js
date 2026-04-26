import { describe, expect, it } from 'vitest';
import { footerHTML } from '../src/footer.js';

describe('footerHTML', () => {
  it('renders the disclaimer popover above the footer icon', () => {
    document.body.innerHTML = footerHTML('en');

    const popover = document.querySelector('.grc-disclaimer .grc-popover');
    expect(popover).not.toBeNull();
    expect(popover.classList.contains('grc-popover-right')).toBe(true);
    expect(popover.classList.contains('grc-popover-down-left')).toBe(false);
    expect(popover.textContent).toContain('may be inaccurate or out of date');
    expect(popover.textContent).toContain('Check for yourself');
  });
});
