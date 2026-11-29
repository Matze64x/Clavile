import { describe, expect, it } from 'vitest';
import { compareIds, formatTimestamp, newId, parseId, parseTimestamp, type Id } from '../../src/core';

describe('timestamps', () => {
	it('parses timestamps as UTC', () => {
		expect(parseTimestamp('1970-01-01T00:00:00Z')).toBe(0);
		expect(parseTimestamp('2026-11-18T18:30:00Z')).toBe(Date.UTC(2026, 10, 18, 18, 30, 0) / 1000);
		expect(parseTimestamp('1969-12-31T23:59:59Z')).toBe(-1);
	});

	it('round-trips timestamps', () => {
		for (const text of ['1970-01-01T00:00:00Z', '2024-02-29T23:59:59Z', '1900-01-01T00:00:00Z', '2200-12-31T23:59:59Z']) {
			expect(formatTimestamp(parseTimestamp(text)!)).toBe(text);
		}
	});

	it.each(['2026-11-18T24:00:00Z', '2026-11-18T18:30Z', '2026-11-18 18:30:00Z', '2026-11-18T18:30:00', '2026-11-18T18:30:00.000Z', '2026-02-30T00:00:00Z', '1899-12-31T23:59:59Z', '2201-01-01T00:00:00Z'])('rejects timestamp %j', (text) => {
		expect(parseTimestamp(text)).toBeNull();
	});
});

describe('ids', () => {
	it('accepts canonical uint64 values', () => {
		expect(parseId('0')).toBe('0');
		expect(parseId('18446744073709551615')).toBe('18446744073709551615');
	});

	it.each(['18446744073709551616', '-1', '007', '', '1.0', ' 1', '1e3'])('rejects %j', (text) => {
		expect(parseId(text)).toBeNull();
	});

	it('compares numerically', () => {
		const ids = ['10', '9', '18446744073709551615', '100', '0'] as Id[];
		expect([...ids].sort(compareIds)).toEqual(['0', '9', '10', '100', '18446744073709551615']);
	});

	it('generates unique non-zero ids', () => {
		const taken = new Set<string>();
		for (let i = 0; i < 1000; i++) {
			const id = newId(taken);
			expect(parseId(id)).toBe(id);
			expect(id).not.toBe('0');
			taken.add(id);
		}
		expect(taken.size).toBe(1000);
	});
});
