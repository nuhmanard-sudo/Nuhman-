import { describe, expect, it } from 'vitest';
import { keepMarks, markWords } from '@/engine/text/layout';

describe('words with a look of their own', () => {
  const red = { c: '#ff0000' };
  it('joins neighbours that look alike and splits them again', () => {
    const a = markWords(undefined, new Set([1, 2]), red, 4)!;
    expect(a).toEqual([{ a: 1, b: 3, ...red }]);
    expect(markWords(a, new Set([2]), { k: 1.5 }, 4)).toEqual([{ a: 1, b: 2, ...red }, { a: 2, b: 3, ...red, k: 1.5 }]);
    expect(markWords(a, new Set([1, 2]), null, 4)).toBeUndefined();
    expect(markWords(a, new Set([1, 2]), { c: undefined }, 4)).toBeUndefined();
  });
  it('stays on its word while the text around it changes', () => {
    const m = [{ a: 1, b: 2, ...red }];
    expect(keepMarks('ഒരു നല്ല ദിവസം', 'ഇന്ന് ഒരു നല്ല ദിവസം', m)).toEqual([{ a: 2, b: 3, ...red }]);
    expect(keepMarks('ഒരു നല്ല ദിവസം', 'ഒരു നല്ലൊരു ദിവസം', m)).toEqual(m);
    expect(keepMarks('ഒരു നല്ല ദിവസം', 'ഒരു നല്ല', m)).toEqual(m);
    expect(keepMarks('ഒരു നല്ല', 'ഒരു', m)).toBeUndefined();
    expect(keepMarks('a b c', 'a c', m)).toBeUndefined();
  });
});
