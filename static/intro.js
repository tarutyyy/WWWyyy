// トップを直接開いたときだけ、紙面が描かれる前に、隠す印を付ける(組み上がった紙面が、一瞬見えないように)。
// JavaScript が動かなければ、このファイルも動かないので、紙面は読める。
// 画面の描画より前に動く必要があるので、アプリのコードとは別のファイルにして、`app.html` で読み込む
// (HTML に直接書くスクリプトは、CSP で禁じている)。
(() => {
	const html = document.documentElement;
	if (location.pathname !== '/' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	html.dataset.intro = '';
	const show = () => delete html.dataset.intro;
	// 読者を待たせない。
	for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
		addEventListener(type, show, { capture: true, passive: true, once: true });
	// アプリが動き出さないときも、紙面は読めるようにする。
	setTimeout(show, 3000);
})();
