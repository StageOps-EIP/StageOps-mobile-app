import { describe, expect, it } from '@jest/globals';

import { toLocalDay } from './time';

describe('toLocalDay', () => {
  it('formats a timestamp as a zero-padded local day', () => {
    expect(toLocalDay(new Date(2026, 0, 5, 9, 15).getTime())).toBe('2026-01-05');
  });

  it('keeps the local day late in the evening', () => {
    expect(toLocalDay(new Date(2026, 11, 31, 23, 59).getTime())).toBe('2026-12-31');
  });
});
