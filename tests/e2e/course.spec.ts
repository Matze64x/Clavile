/** The course: lessons from the menu, the learning plan, practice rounds and topic settings. */
import { expect, test, type Page } from '@playwright/test';
import { answer, answerCurrent, backToMenu, card, continueButton, closeDialog, openCard, openTopicSettings, pianoKey, prompt, shownRound, startRound, waitForApp, wrongKey } from './app';

test('the course starts with the first lesson; a finished lesson is ticked on the plan', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await expect(page.getByRole('region', { name: 'Course' })).toContainText(/0 \/ \d+ steps/);
	await page.getByRole('button', { name: /^Start: Black-key groups/ }).click();
	await expect(page.locator('strong', { hasText: 'Black-key groups' })).toBeVisible();

	// page 1: explanation only
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	// page 2: a task; a wrong key says so, the right one goes on
	await expect(prompt(page)).toHaveText('Play the lowest black key of a group of three.');
	await expect(page.getByRole('button', { name: 'Next', exact: true })).toHaveCount(0);
	await pianoKey(page, 60).click();
	await expect(page.getByText('Not that one. Try again.')).toBeVisible();
	await pianoKey(page, 66).click();
	await expect(page.getByText('That’s it.')).toBeVisible();
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	// page 3, the last
	await pianoKey(page, 63).click();
	await expect(page.getByText('Right!')).toBeVisible();
	await page.getByRole('button', { name: 'Next lesson', exact: true }).click();
	await expect(page.locator('strong', { hasText: 'White-key names' })).toBeVisible();

	// the plan ticks it, and the menu counts it
	await page.goto('/#/plan');
	await expect(page.getByRole('button', { name: /^Black-key groups.*completed$/ })).toBeVisible();
	await expect(page.getByRole('button', { name: /^White-key names.*not completed yet$/ })).toBeVisible();
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(page.getByRole('region', { name: 'Course' })).toContainText(/1 \/ \d+ steps/);
	await expect(page.getByRole('button', { name: /^Continue: White-key names/ })).toBeVisible();
});

/** Plays through the lesson "White-key names" (open) up to its last answer */
async function takeWhiteKeyNames(page: Page) {
	const KEYS: Record<string, number> = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71 };
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	for (let i = 0; i < 7; i++) {
		const letter = /Play an? ([A-G])\./.exec((await prompt(page).textContent()) ?? '')![1]!;
		await pianoKey(page, KEYS[letter]!).click();
		if (i < 6) await page.getByRole('button', { name: 'Next', exact: true }).click();
	}
}

test('after a lesson the course practices what it taught; a passed round goes on with the course', async ({ page }) => {
	await page.goto('/#/learn/keyboard/white-names');
	await waitForApp(page);
	await takeWhiteKeyNames(page);
	// the lesson's last button leads to practicing it: a round at the keyboard's first level
	await page.getByRole('button', { name: 'Practice it', exact: true }).click();
	await expect(page.getByText('1 / 10')).toBeVisible();
	await expect(page.getByText('The keyboard 1 point')).toBeVisible();
	for (let i = 0; i < 10; i++) await answerCurrent(page);
	await expect(page.getByText('10 of 10 right at the first try: level passed')).toBeVisible();
	await page.getByRole('button', { name: 'Continue course' }).click();
	// (Black-key groups wasn't done: the course goes back for it)
	await expect(page.locator('strong', { hasText: 'Black-key groups' })).toBeVisible();

	// the plan ticks the practice step; the menu offers the missing lesson
	await page.goto('/#/plan');
	await expect(page.getByRole('button', { name: /^Practice: White keys by name.*passed$/ })).toBeVisible();
	await expect(page.getByRole('button', { name: /^White-key names.*completed$/ })).toBeVisible();
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(page.getByRole('region', { name: 'Course' })).toContainText(/2 \/ \d+ steps/);
	await expect(page.getByRole('button', { name: /^Continue: Black-key groups/ })).toBeVisible();
});

test('a round that doesn’t pass its level says how many would', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startRound(page, 'The keyboard', 1);
	for (let i = 0; i < 3; i++) {
		const { questions, progress } = await shownRound(page);
		await pianoKey(page, wrongKey(questions[progress.length]!)).click();
		await answerCurrent(page);
	}
	for (let i = 3; i < 10; i++) await answerCurrent(page);
	await expect(page.getByText('7 of 10 right at the first try (8 pass the level)')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Continue course' })).toHaveCount(0);
	// the three missed, with why; and the way back to the lesson that teaches the level
	await expect(page.getByRole('region', { name: 'Missed at the first try' }).getByRole('listitem')).toHaveCount(3);
	await page.getByRole('button', { name: 'Revisit the lesson “White-key names” ›' }).click();
	await expect(page.locator('strong', { hasText: 'White-key names' })).toBeVisible();
	await page.getByRole('button', { name: 'Back to The keyboard' }).click();
	await expect(page.getByRole('region', { name: 'Course' })).toContainText(/0 \/ \d+ steps/);
});

test('right at the first try, a round goes on by itself; after a mistake it explains and waits; the ⓘ explains the level', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startRound(page, 'The keyboard', 1);
	// the ⓘ beside the short prompt explains it in full
	const info = page.getByRole('button', { name: 'How to answer', exact: true });
	await info.click();
	await expect(info).toHaveAttribute('aria-expanded', 'true');
	await expect(page.getByText(/^Play the white key named, in any octave\./)).toBeVisible();
	// right: "Right!", no explanation or Next, then the next question
	let { questions, progress } = await shownRound(page);
	await answer(page, questions[progress.length]!);
	await expect(page.getByText('Right!', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Next', exact: true })).toHaveCount(0);
	await expect(page.getByText('2 / 10', { exact: true })).toBeVisible();
	// a mistake first: the explanation stays until Next
	({ questions, progress } = await shownRound(page));
	await pianoKey(page, wrongKey(questions[progress.length]!)).click();
	await answer(page, questions[progress.length]!);
	await expect(page.getByText(questions[progress.length]!.explain)).toBeVisible();
	await page.waitForTimeout(1500);
	await expect(page.getByText('2 / 10', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	await expect(page.getByText('3 / 10', { exact: true })).toBeVisible();
});

test('a practice round answered to the end shows its points and first-try count', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startRound(page, 'The keyboard', 1);
	// the first question: a mistake first
	const { questions } = await shownRound(page);
	await pianoKey(page, wrongKey(questions[0]!)).click();
	await expect(page.getByText('Not that one. Try again.')).toBeVisible();
	for (let i = 0; i < 10; i++) await answerCurrent(page);
	await expect(page.getByRole('heading', { name: 'Done!' })).toBeVisible();
	await expect(page.getByText('+1 point')).toBeVisible();
	await expect(page.getByText('9 of 10 right at the first try')).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'The keyboard');
	await expect(card(page, 'The keyboard')).toContainText('1 round');
	await expect(continueButton(page, 'The keyboard')).toHaveCount(0);
});

test('leaving a round and continuing resumes at the same question', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startRound(page, 'Scales', 1);
	await answerCurrent(page);
	await answerCurrent(page);
	const { questions } = await shownRound(page);
	await backToMenu(page);
	await page.reload();
	await openCard(page, 'Scales');
	await continueButton(page, 'Scales').click();
	await expect(prompt(page)).toHaveText(questions[2]!.prompt);
	await expect(page.getByText('3 / 10')).toBeVisible();
});

test('a topic’s settings change the key names on the piano', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startRound(page, 'The keyboard', 1);
	// the keyboard topic shows no names by default
	await expect(pianoKey(page, 60)).toHaveText('');
	await backToMenu(page);
	const dialog = await openTopicSettings(page, 'The keyboard');
	await dialog.getByRole('radiogroup', { name: 'Key names on the piano' }).getByText('All', { exact: true }).click();
	// (changes apply at once: only the × closes it, no Done)
	await expect(dialog.getByRole('button', { name: 'Done' })).toHaveCount(0);
	await closeDialog(dialog);
	await continueButton(page, 'The keyboard').click();
	await expect(pianoKey(page, 60)).toHaveText('C4');
	await expect(pianoKey(page, 62)).toHaveText('D');
});

test('a level’s card shows the last rounds, and after two passed in a row suggests the next level', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	for (let n = 0; n < 2; n++) {
		await startRound(page, 'The keyboard', 1);
		for (let i = 0; i < 10; i++) await answerCurrent(page);
		await page.getByRole('button', { name: 'Menu', exact: true }).click();
	}
	const keyboard = card(page, 'The keyboard');
	await expect(keyboard).toContainText('Last rounds: 10/10 · 10/10');
	await expect(keyboard).toContainText('✓ Passed');
	await keyboard.getByRole('button', { name: 'Two passed in a row: try 2 points ›' }).click();
	await expect(keyboard.getByRole('button', { name: 'Practice The keyboard, 2 points' })).toBeVisible();
	await expect(keyboard).not.toContainText('Last rounds');
});

test('a level not taught yet points to its lesson (and can still be practiced)', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'The keyboard');
	const keyboard = card(page, 'The keyboard');
	await expect(keyboard.getByRole('button', { name: 'Practice The keyboard, 1 point' })).toBeEnabled();
	await keyboard.getByRole('button', { name: 'Taught in the lesson “White-key names” ›' }).click();
	await expect(page.locator('strong', { hasText: 'White-key names' })).toBeVisible();
});

test('a passed level comes back for review when it’s due; a review leads back to the course', async ({ page }) => {
	await page.clock.install();
	await page.goto('/#/learn/keyboard/white-names');
	await waitForApp(page);
	await takeWhiteKeyNames(page);
	await page.getByRole('button', { name: 'Practice it', exact: true }).click();
	for (let i = 0; i < 10; i++) await answerCurrent(page);
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	const course = page.getByRole('region', { name: 'Course' });
	await expect(course).toBeVisible();
	await expect(course.getByRole('button', { name: /^Review/ })).toHaveCount(0);

	// three days later it's due; after five, long overdue: the review comes before the next lesson
	await page.clock.fastForward(3 * 24 * 60 * 60 * 1000);
	await expect(course.getByRole('button', { name: /^Review: 1 level due/ })).not.toHaveClass(/primary/);
	await page.clock.fastForward(2 * 24 * 60 * 60 * 1000);
	await expect(course.getByRole('button', { name: /^Continue: Black-key groups/ })).not.toHaveClass(/primary/);
	await course.getByRole('button', { name: /^First a review: 1 level due/ }).click();
	await expect(page.getByText('Review The keyboard')).toBeVisible();
	for (let i = 0; i < 10; i++) await answerCurrent(page);
	await expect(page.getByText('10 of 10 right at the first try.')).toBeVisible();
	await expect(page.getByText('level passed')).toHaveCount(0);
	await page.getByRole('button', { name: 'Continue course' }).click();
	await expect(page.locator('strong', { hasText: 'Black-key groups' })).toBeVisible();
	await page.goto('/');
	await expect(course.getByRole('button', { name: /^Review/ })).toHaveCount(0);
});
