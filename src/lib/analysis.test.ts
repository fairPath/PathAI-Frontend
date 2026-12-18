import { describe, expect, it } from 'vitest';

import { parseAnalysisResponse } from './analysis';

const row = {
  analysis_id: '11111111-1111-1111-1111-111111111111',
  status: 'PROCESSING',
  created_at: '2026-12-18T10:00:00Z',
  error_code: null,
  retryable: null,
  scores: null,
  issues: null,
  model: null,
  pipeline_version: null,
};

describe('parseAnalysisResponse', () => {
  it('accepts a row with an ISO created_at', () => {
    expect(parseAnalysisResponse(row)).toEqual(row);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['unparseable', 'banana'],
    // Date.parse(123) would read it as the year 123, so a number must not pass.
    ['a number', 123],
  ])(
    'rejects a row whose created_at is %s, so polling can always reach its cap',
    (_, createdAt) => {
      expect(() => parseAnalysisResponse({ ...row, created_at: createdAt })).toThrow(
        'Invalid analysis response'
      );
    }
  );
});
