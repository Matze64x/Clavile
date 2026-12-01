/**
 * The page shown, kept in the URL's hash (#/round/<id>, #/learn/<kind>[/<lesson>], #/plan, #/stats,
 * #/songs, #/song/<id> (play along), #/song/<id>/edit, else the
 * menu), so reloading keeps it. Hashes that don't name a page (an unknown lesson, a typo) are
 * replaced with what's shown.
 *
 * Every page replaces the current history entry: the app never adds one, so the phone's swipe back
 * has nothing to go back to (user 2026-11-28: it fired when drawing from a dot at the left edge in
 * Links; the ‹ buttons are the way back).
 */
import { topicInfo, isTeachingTopic, type TopicKind } from '../course/catalog';
import type { Id } from '../core';

export type Route = { page: 'home' } | { page: 'stats' } | { page: 'plan' } | { page: 'round'; id: Id } | { page: 'learn'; kind: TopicKind } | { page: 'lesson'; kind: TopicKind; lesson: string } | { page: 'songs' } | { page: 'song'; id: Id; edit: boolean };

export function parseRoute(hash: string): Route {
	const [, page, arg, lesson] = hash.split('/');
	if (page === 'stats') return { page: 'stats' };
	if (page === 'plan') return { page: 'plan' };
	if (page === 'songs') return { page: 'songs' };
	if (page === 'song' && arg) return { page: 'song', id: arg as Id, edit: lesson === 'edit' };
	if (page === 'round' && arg) return { page: 'round', id: arg as Id };
	if (page === 'learn' && arg && isTeachingTopic(arg)) {
		if (lesson && topicInfo(arg).lessons.includes(lesson)) return { page: 'lesson', kind: arg, lesson };
		return { page: 'learn', kind: arg };
	}
	return { page: 'home' };
}

/** The hash that names a route ('' for the menu) */
export function hashOf(route: Route): string {
	switch (route.page) {
		case 'home':
			return '';
		case 'stats':
			return '#/stats';
		case 'plan':
			return '#/plan';
		case 'round':
			return `#/round/${route.id}`;
		case 'learn':
			return `#/learn/${route.kind}`;
		case 'lesson':
			return `#/learn/${route.kind}/${route.lesson}`;
		case 'songs':
			return '#/songs';
		case 'song':
			return `#/song/${route.id}${route.edit ? '/edit' : ''}`;
	}
}

const url = (hash: string) => hash || location.pathname + location.search;

class Router {
	route = $state<Route>({ page: 'home' });

	/** Reads the URL and follows changes to it (a hash typed or followed). Returns a function to stop. */
	start(): () => void {
		this.#settle();
		const onChange = () => this.#settle();
		window.addEventListener('hashchange', onChange);
		return () => window.removeEventListener('hashchange', onChange);
	}

	/** Opens a page (in place of the current one: see the top) */
	go(hash: string): void {
		this.replace(hash);
	}

	/** Shows a page in place of the current one */
	replace(hash: string): void {
		history.replaceState(null, '', url(hash));
		this.#show(parseRoute(hash));
	}

	/** Goes back to the parent page `to` (the ‹ button) */
	back(to: string): void {
		this.replace(to);
	}

	/** Back to the menu */
	home(): void {
		this.replace('');
	}

	#settle(): void {
		const route = parseRoute(location.hash);
		// (a hash that doesn't name a page is replaced with what's shown)
		if (hashOf(route) !== (location.hash === '#/' ? '' : location.hash)) history.replaceState(null, '', url(hashOf(route)));
		this.#show(route);
	}

	#show(route: Route): void {
		this.route = route;
		window.scrollTo(0, 0);
	}
}

export const router = new Router();
