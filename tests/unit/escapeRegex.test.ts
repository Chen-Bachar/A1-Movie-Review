import { escapeRegex } from '../../src/utils/escapeRegex';

describe('escapeRegex', () => {
  it.each(['.*', '(', ')', '[a-z]', 'a+b?', '^start$', 'a|b', '{2}', 'back\\slash', '('.repeat(3)])(
    'makes %j match only itself',
    (text) => {
      const pattern = new RegExp(escapeRegex(text));

      expect(pattern.exec(`before ${text} after`)?.[0]).toBe(text);
      expect(pattern.test('something else')).toBe(false);
    },
  );

  it('leaves ordinary text unchanged', () => {
    expect(escapeRegex('Blade Runner 2049')).toBe('Blade Runner 2049');
  });
});
