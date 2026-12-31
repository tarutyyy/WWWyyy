import { expect, test, type Page } from '@playwright/test';
import articles from '../lib/data/content/arrangements.json' with { type: 'json' };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('トップページには見出しとサブタイトルが表示される', async ({ page }) => {
	await page.goto('/');

	await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
	await expect(page.getByText('たるてぃのウェブサイト')).toBeVisible();
	// 見出し、サブタイトルの順に並ぶ。その後ろに目次が続く。
	await expect(page.locator('main')).toHaveText(/^\s*WWWyyy\s*たるてぃのウェブサイト/);
});

test('X や GitHub へのリンクは、トップページに置かない', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('link', { name: 'X', exact: true })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
});

const contents = (page: Page) => page.getByRole('navigation', { name: '目次' });
const nodeCount = (article: (typeof articles)[number]) =>
	new Set(article.order.flatMap((item) => (item.kind === 'node' ? [item.id] : []))).size;

test('目次に、すべての紙面の題名と、考えの数が並び、記事へ移れる', async ({ page }) => {
	await page.goto('/');
	const rows = contents(page).getByRole('listitem');
	// 記事の行の後ろに、タグの行がある
	await expect(rows).toHaveText([
		...articles.map(
			(article) =>
				new RegExp(
					`^\\s*${escape(article.title)}\\s*考え ${nodeCount(article)} ${nodeCount(article) < 10 ? 'つ' : '個'}\\s*$`
				)
		),
		/^\s*タグ\s*\d+ 個\s*$/
	]);
	// トップには、罫線、検索欄、タグクラウドを置かない
	await expect(page.locator('hr')).toHaveCount(0);
	await expect(page.getByRole('search')).toHaveCount(0);
	await expect(page.getByRole('navigation', { name: 'タグ', exact: true })).toHaveCount(0);

	const [about] = articles;
	await contents(page).getByRole('link', { name: about.title, exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/articles/${about.id}$`));
	await expect(page.getByRole('heading', { level: 1, name: about.title })).toBeVisible();

	// 左上のサイト名から、トップへ戻れる
	await page.getByRole('banner').getByRole('link', { name: 'WWWyyy' }).click();
	await expect(page).toHaveURL('/');
});

test('目次では、今いる紙面の行だけが、下線のない「いまここ」になる', async ({ page }) => {
	// 本物のデータの記事は 1 つなので、もう一方の行には、タグの行を使う
	const [first] = articles;
	await page.goto(`/articles/${first.id}`);
	const current = contents(page).getByRole('link', { name: first.title, exact: true });
	const other = contents(page).getByRole('link', { name: 'タグ', exact: true });
	await expect(current).toHaveAttribute('aria-current', 'page');
	await expect(other).not.toHaveAttribute('aria-current');
	await expect(contents(page).getByRole('listitem').first()).toContainText('いまここ');
	await expect(current.locator('span')).toHaveCSS('text-decoration-line', 'none');
	await expect(other.locator('span')).toHaveCSS('text-decoration-line', 'underline');
	await expect(other.locator('span')).toHaveCSS('text-decoration-thickness', '1px');
});

test('トップは、1 画面に収まり、横にはみ出さない', async ({ page }) => {
	for (const size of [
		{ width: 1280, height: 800 },
		{ width: 390, height: 844 }
	]) {
		await page.setViewportSize(size);
		await page.goto('/');
		await expect(page.getByRole('button', { name: 'AI Agent をつなぐ' })).toBeInViewport();
		const overflow = await page.evaluate(() => {
			const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
			return { x: scrollWidth - clientWidth, y: scrollHeight - clientHeight };
		});
		expect(overflow, `${size.width}px`).toEqual({ x: 0, y: 0 });
	}
});

test('ホバーの太い線は、左から引かれ、右へ抜ける', async ({ page }) => {
	await page.goto('/');
	const link = contents(page).getByRole('link', { name: articles[0].title, exact: true });
	const line = link.locator('span');
	// ふだんは、右端に幅 0 で待つ
	await expect(line).toHaveCSS('background-size', '0px 3px');
	await expect(line).toHaveCSS('background-position', '100% 100%');
	await link.hover();
	await expect(line).toHaveCSS('background-size', '100% 3px');
	await expect(line).toHaveCSS('background-position', '0px 100%');
	await page.mouse.move(0, 0);
	await expect(line).toHaveCSS('background-position', '100% 100%');
	await expect(line).toHaveCSS('background-size', '0px 3px');

	await link.focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(line).toHaveCSS('background-size', '100% 3px');
});

test('背景色は #f7f4ef', async ({ page }) => {
	await page.goto('/');

	const background = await page.evaluate(
		() => getComputedStyle(document.documentElement).backgroundColor
	);
	expect(background).toBe('rgb(247, 244, 239)');
});
