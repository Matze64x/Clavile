/** Lesson and question text as HTML: escaped, with `**bold**` made bold (the only markup it has). */
export function formatText(text: string): string {
	const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	return escaped.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
