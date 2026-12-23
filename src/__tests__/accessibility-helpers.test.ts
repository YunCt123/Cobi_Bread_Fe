import test from 'node:test';
import assert from 'node:assert/strict';
import { getNextFocusTrapIndex } from '@/utils/focusTrap';

test('getNextFocusTrapIndex cycles Tab forward and Shift+Tab backward inside dialog', () => {
  // Normal forward wrap
  assert.equal(getNextFocusTrapIndex(2, 3, false), 0);
  // Normal backward wrap
  assert.equal(getNextFocusTrapIndex(0, 3, true), 2);
  // Middle element leaves browser handling alone (returns null)
  assert.equal(getNextFocusTrapIndex(1, 3, false), null);
  assert.equal(getNextFocusTrapIndex(1, 3, true), null);
  // Focus outside container (-1) wraps into container
  assert.equal(getNextFocusTrapIndex(-1, 3, false), 0);
  assert.equal(getNextFocusTrapIndex(-1, 3, true), 2);
  // Empty focusable list returns null
  assert.equal(getNextFocusTrapIndex(0, 0, false), null);
});
