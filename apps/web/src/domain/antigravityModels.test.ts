import { expect, test } from 'vitest';
import { suggestedAntigravityModel } from './antigravityModels';

test('careful work gets the stronger model, tool jobs the light one', () => {
  expect(suggestedAntigravityModel('factChecker')).toBe('Gemini Neon (High)');
  expect(suggestedAntigravityModel('seoSpecialist')).toBe('Gemini Helium (High)');
  expect(suggestedAntigravityModel('editor')).toBe('Gemini Helium (Medium)');
});
