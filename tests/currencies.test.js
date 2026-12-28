import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CURRENCIES, MAX_AMOUNT, clampAmount, formatMoney, getBreakdown, getCurrency,
  getPalette, getVisualTier, parseAmountInput,
} from '../src/currencies.js';
import { NOTE_MAP } from '../src/note-assets.js';

test('currency list is consistent and defaults to CNY', () => {
  assert.equal(getCurrency('cny').code, 'CNY');
  assert.equal(getCurrency('not-a-code').code, 'CNY');
  assert.equal(new Set(CURRENCIES.map((c) => c.code)).size, CURRENCIES.length);
  assert.ok(CURRENCIES.length >= 8);
  for (const currency of CURRENCIES) {
    assert.equal(currency.palettes.length, currency.notes.length, `${currency.code} palettes`);
    assert.deepEqual([...currency.notes].sort((a, b) => b - a), currency.notes, `${currency.code} descending notes`);
    assert.ok(currency.notes.every((n) => Number.isInteger(n) && n > 0));
    assert.ok(currency.accent.startsWith('#'));
  }
});

test('every denomination has a bundled front and back', () => {
  const projectRoot = fileURLToPath(new URL('..', import.meta.url));
  for (const currency of CURRENCIES) {
    for (const denom of currency.notes) {
      const asset = NOTE_MAP.get(`${currency.code}:${denom}`);
      assert.ok(asset, `missing asset for ${currency.code} ${denom}`);
      assert.ok(asset.aspect > 1.4 && asset.aspect < 2.7, `${currency.code} ${denom} aspect`);
      assert.ok(existsSync(`${projectRoot}public/${asset.file}`), `missing file ${asset.file}`);
      const back = asset.file.replace('.webp', '-back.webp');
      assert.ok(existsSync(`${projectRoot}public/${back}`), `missing file ${back}`);
    }
  }
});

test('breakdown uses the largest notes first and counts every note', () => {
  const cny = getBreakdown(12_345, 'CNY');
  assert.deepEqual(cny.items, [
    { denom: 100, count: 123 },
    { denom: 50, count: 0 },
    { denom: 20, count: 2 },
    { denom: 10, count: 0 },
    { denom: 5, count: 1 },
    { denom: 1, count: 0 },
  ]);
  assert.equal(cny.totalNotes, 126);
  assert.equal(cny.notesValue, 12_345);
  assert.equal(cny.coinRemainder, 0);
  assert.equal(cny.largest, 100);
  assert.equal(cny.topCount, 123);
});

test('amounts below a currency’s smallest note are reported as coins', () => {
  const eur12 = getBreakdown(12, 'EUR');
  assert.equal(eur12.totalNotes, 1);
  assert.equal(eur12.notesValue, 10);
  assert.equal(eur12.coinRemainder, 2);
  assert.deepEqual(eur12.items.filter((i) => i.count), [{ denom: 10, count: 1 }]);

  const eur3 = getBreakdown(3, 'EUR');
  assert.equal(eur3.totalNotes, 0);
  assert.equal(eur3.notesValue, 0);
  assert.equal(eur3.coinRemainder, 3);
  assert.equal(eur3.largest, null);
});

test('banknote sets specific to a currency are respected', () => {
  const cad = getBreakdown(130, 'CAD');
  assert.deepEqual(cad.items, [
    { denom: 100, count: 1 },
    { denom: 50, count: 0 },
    { denom: 20, count: 1 },
    { denom: 5, count: 2 },
  ]);
  assert.equal(cad.coinRemainder, 0);

  const jpy = getBreakdown(12_000, 'JPY');
  assert.deepEqual(jpy.items.filter((i) => i.count), [{ denom: 10_000, count: 1 }, { denom: 2_000, count: 1 }]);
  assert.equal(jpy.totalNotes, 2);

  const inr = getBreakdown(1_870, 'INR');
  assert.deepEqual(inr.items.filter((i) => i.count), [
    { denom: 500, count: 3 }, { denom: 200, count: 1 }, { denom: 100, count: 1 }, { denom: 50, count: 1 }, { denom: 20, count: 1 },
  ]);
  assert.equal(inr.totalNotes, 7);
  assert.equal(inr.coinRemainder, 0);
});

test('zero, negative, fractional and oversized amounts are clamped safely', () => {
  assert.equal(clampAmount(-50), 0);
  assert.equal(clampAmount(12.9), 12);
  assert.equal(clampAmount(1e15), MAX_AMOUNT);
  assert.equal(clampAmount('abc'), 0);
  const zero = getBreakdown(0, 'CNY');
  assert.equal(zero.totalNotes, 0);
  assert.equal(zero.coinRemainder, 0);
  assert.equal(getBreakdown(MAX_AMOUNT, 'CNY').notesValue + getBreakdown(MAX_AMOUNT, 'CNY').coinRemainder, MAX_AMOUNT);
});

test('input parsing strips formatting and keeps at most nine digits', () => {
  assert.equal(parseAmountInput('¥1,234,567'), 1_234_567);
  assert.equal(parseAmountInput('12a3b4'), 1_234);
  assert.equal(parseAmountInput('000123'), 123);
  assert.equal(parseAmountInput(''), 0);
  assert.equal(parseAmountInput('abc'), 0);
  assert.equal(parseAmountInput('1234567890123'), 123_456_789);
});

test('formatting follows the selected currency', () => {
  assert.equal(formatMoney(1234, 'CNY'), '¥1,234');
  assert.equal(formatMoney(1234, 'USD'), '$1,234');
  assert.equal(formatMoney(1234, 'EUR'), '€1,234');
  assert.equal(formatMoney(1234, 'GBP'), '£1,234');
  assert.equal(formatMoney(1234, 'AUD'), 'A$1,234');
  assert.equal(formatMoney(1234, 'KRW'), '₩1,234');
  assert.equal(formatMoney(1234, 'inr'), '₹1,234');
});

test('visual tiers grow relative to the largest note', () => {
  const cnyTiers = [0, 100, 999, 1_000, 9_999, 10_000, 99_999, 100_000, 999_999, 1_000_000, 9_999_999, 10_000_000]
    .map((amount) => getVisualTier(amount, 'CNY'));
  assert.deepEqual(cnyTiers, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
  assert.equal(getVisualTier(10_000, 'JPY'), 1);
  assert.equal(getVisualTier(100_000, 'JPY'), 2);
  assert.equal(getVisualTier(1_000_000, 'JPY'), 3);
  assert.equal(getVisualTier(100_000_000, 'JPY'), 5);
  assert.equal(getVisualTier(999_999_999, 'JPY'), 5);
});

test('every denomination resolves to a palette pair', () => {
  for (const currency of CURRENCIES) {
    for (const denom of currency.notes) {
      const palette = getPalette(currency, denom);
      assert.match(palette.base, /^#[0-9a-f]{6}$/i);
      assert.match(palette.accent, /^#[0-9a-f]{6}$/i);
    }
  }
});
