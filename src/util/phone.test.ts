import assert from 'node:assert/strict'
import { test } from 'node:test'

import { withDialCode } from './phone.ts'

void test('a national number gets the dial code of the selected country', () => {
  assert.equal(withDialCode('07911123456', '+44', '44'), '+4407911123456')
  assert.equal(withDialCode('7911 123456', '', '44'), '+447911 123456')
  assert.equal(withDialCode('0', '+44 7911 123456', '44'), '+440')
})

void test('a number with a "+", an emptied field and a deleted "+" stay as they are', () => {
  assert.equal(withDialCode('+49 151', '+44', '44'), '+49 151')
  assert.equal(withDialCode('', '+44', '44'), '')
  assert.equal(withDialCode('44 7911', '+44 7911', '44'), '44 7911')
})
