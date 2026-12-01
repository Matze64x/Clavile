import type { Song } from '../../core';

export function songTitle(song: Pick<Song, 'title'>): string {
	return song.title || 'Untitled song';
}
