import { describe, it, expect } from 'vitest';
import { DEFAULT_PREFERENCES, orderByPreferred, sanitizePreferences } from './prefs';

const link = (platform: string) => ({ platform, url: `https://x/${platform}` });

describe('sanitizePreferences', () => {
	it('keeps a valid non-empty platform id', () => {
		expect(sanitizePreferences({ preferredPlatform: 'spotify' })).toEqual({
			preferredPlatform: 'spotify'
		});
	});

	it('collapses missing / empty / non-string values to no preference', () => {
		expect(sanitizePreferences({ preferredPlatform: '' })).toEqual(DEFAULT_PREFERENCES);
		expect(sanitizePreferences({ preferredPlatform: 42 })).toEqual(DEFAULT_PREFERENCES);
		expect(sanitizePreferences({ preferredPlatform: null })).toEqual(DEFAULT_PREFERENCES);
		expect(sanitizePreferences({})).toEqual(DEFAULT_PREFERENCES);
	});

	it('returns defaults for non-object input', () => {
		expect(sanitizePreferences(undefined)).toEqual(DEFAULT_PREFERENCES);
		expect(sanitizePreferences('nope')).toEqual(DEFAULT_PREFERENCES);
		expect(sanitizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
	});

	it('does not share the default object identity (isolated copies)', () => {
		const a = sanitizePreferences(undefined);
		const b = sanitizePreferences(undefined);
		expect(a).not.toBe(b);
		expect(a).not.toBe(DEFAULT_PREFERENCES);
	});
});

describe('orderByPreferred', () => {
	const links = [link('spotify'), link('appleMusic'), link('youtube')];

	it('moves the preferred platform to the front, preserving the rest of the order', () => {
		expect(orderByPreferred(links, 'youtube').map((l) => l.platform)).toEqual([
			'youtube',
			'spotify',
			'appleMusic'
		]);
		expect(orderByPreferred(links, 'appleMusic').map((l) => l.platform)).toEqual([
			'appleMusic',
			'spotify',
			'youtube'
		]);
	});

	it('keeps the default order when there is no preference', () => {
		expect(orderByPreferred(links, null).map((l) => l.platform)).toEqual([
			'spotify',
			'appleMusic',
			'youtube'
		]);
	});

	it('keeps the default order when the preferred platform is absent from the list', () => {
		expect(orderByPreferred(links, 'tidal').map((l) => l.platform)).toEqual([
			'spotify',
			'appleMusic',
			'youtube'
		]);
	});

	it('groups multiple entries for the preferred platform (e.g. exact + search) first', () => {
		const withExact = [
			link('spotify'),
			{ platform: 'appleMusic', url: 'exact' },
			{ platform: 'appleMusic', url: 'search' },
			link('youtube')
		];
		expect(orderByPreferred(withExact, 'appleMusic')).toEqual([
			{ platform: 'appleMusic', url: 'exact' },
			{ platform: 'appleMusic', url: 'search' },
			link('spotify'),
			link('youtube')
		]);
	});

	it('is pure — never mutates the input', () => {
		const input = [link('spotify'), link('youtube')];
		const snapshot = structuredClone(input);
		const out = orderByPreferred(input, 'youtube');
		expect(input).toEqual(snapshot);
		expect(out).not.toBe(input);
	});
});
