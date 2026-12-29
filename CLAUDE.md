# CLAUDE.md — WWWyyy 開発指針

このファイルは Claude Code 向けの指針です。サイトの世界観は `docs/concept.md`、
技術構成と将来構想は `docs/architecture.md`、情報モデルの設計(確定・方針・未定を区別して記録)は `docs/model.md`、
今後の計画は `docs/roadmap.md` を読んでください。`docs/model.md` の「未定」は、確定事項として扱わないでください。

## 前提

- このプロジェクトは、たるてぃさんが SvelteKit を学習する場でもあります。
  重要な判断をしたときは、その理由を説明してください。
- コミュニケーションは日本語の敬語で行います。ドキュメントも日本語で書きます。
- SvelteKit は初心者です。ディレクトリ構造やファイルの役割を、必要に応じて説明してください。

## 作業ルール

- 指示があるまで `git commit` と `git push` をしない。
- Cloudflare への実際のデプロイ、DNS や外部サービスの設定変更をしない。
- シークレットや認証情報をコミットしない。
- 未確定の仕様を確定事項として扱わない。未実装の構想を先走って実装しない。
- 実際に実行していないテストを成功扱いにしない。型チェックの無効化やエラーの握りつぶしをしない。
- 不要な依存関係、空のモジュール、過剰な抽象化を増やさない。
- 既存のユーザーの変更を勝手に消さない。
- AI の書いた文章を `{@html}` で出さない。リンクにもしない。読者用の MCP に、紙面の外に影響する道具を足さない(`docs/architecture.md` の 6.5)。
- データ(`src/lib/data/`)のファイルを直接編集しない。データは MCP の著者の道具で書く。サンプルの整理など、ユーザーが指示したときは例外。
  `.claude/settings.json` が、直接の書き込みの前に、必ず確認を求める(#67)。

## ブランチ

`feature → staging → master`。ただし当面は開発速度を優先し、`staging` を経由しない運用も許容する。

`staging` は試験用のブランチで、`master` が本番(2026-12-20 に確認)。サンプルの Node・タグ・架空の記事などの試作データは、
`staging` で試すためのもので、本番の `master` では公開しない。
そのため、データは置き場所で分けてある(本物は `src/lib/data/content/`、サンプルは `src/lib/data/sample/`)。
本番のビルドにはサンプルデータが入らない(`src/lib/site-data.ts` と `vite.config.ts`。詳しくは README の「データの置き場所」)。

## 技術方針

- アプリケーションコードは TypeScript(strict)。ツールが要求する設定ファイルの JavaScript は許容。
- Svelte 5 の runes を使う(`$state`、`$derived`、`$props` など)。旧来の記法(`export let`、`$:`)は使わない。
- スタイルは Vanilla CSS。Tailwind、UI コンポーネントライブラリ、アニメーションライブラリは導入しない。
- 全ページを静的生成する(`src/routes/+layout.ts` の `prerender = true`)。
  SPA 的な操作感のために SSR を無効化(`ssr = false`)しない。
- アニメーションは Web Animations API を使う(文字遷移エンジンの段階で導入)。
- Rust / WASM は、実測でボトルネックになるまで導入しない。

## デザイン方針(要点)

背景 `#f7f4ef`、明朝体、横組み、通常の縦スクロール。書籍の組版を意識し、余白・行長・行間・字間を丁寧に設計する。
グラデーション、カード型 UI、ドロップシャドウ、過剰な角丸、装飾目的の背景・アイコン、
LP や SaaS 風のデザインは、明確な理由がない限り入れない。詳細は `docs/concept.md`。

## 開発環境

Nix Flakes + direnv。Node.js 24、pnpm、wrangler は `flake.nix` が提供する。グローバルインストールは避ける。
コマンドは README の表を参照。direnv が効いていないシェルでは `nix develop -c pnpm ...` を使う。

Nix 2.36 では `flake.lock` の入力取得が止まることがある。
その場合は `nix flake archive --option substitute false` を実行する。

## デプロイ

`pnpm run deploy`(`vite build && cf deploy --prebuilt`)。Cloudflare の CLI は `cf` を使い、wrangler ではデプロイしない
(アダプター v10 の出力形式 `.cloudflare/output/v1` を wrangler が認識しないため)。
実際のデプロイは、ユーザーの明示的な指示があったときだけ行う。確認には `--dry-run` を使う。

## 変更後に実行する確認

`pnpm run check`、`pnpm run lint`、`pnpm run build`、`pnpm run test:e2e` を実行し、結果を正直に報告する。
見た目を変えたときは、デスクトップとモバイルの両方を実際に表示して確認する。

## 実装済みと未実装の区別

ドキュメントや説明では、実装済みの機能と構想段階のものを必ず区別する。
現在の実装済み範囲は、Step 1 の検証用の最小実装(Node(`SprigNode`)の型、ID からの取得、記事の解決、
暫定の JSON と静的生成された記事ページ)と、Step 2 の検証用の実装(Node とは別の実体であるタグ、相互に引く処理、重み、
あいまい検索、関連タグ、タグページ)と、Step 3 のモデルの移行(Node の版・著者・日時、`CombinationEdge`、
Node との相互参照、骨格が部分グラフの `Arrangement`。記事は Arrangement で表す)である。トップページは、サイト名・サブタイトル・検索欄・タグクラウド・記事の題名の一覧に作り替えてあり、
仕上げるまで `staging` に置く(X・GitHub へのリンクは外してある)。
ページの移動では、字が組み変わる(`src/lib/transition/`、`+layout.svelte`)。読者は、画面に AI Agent を MCP でつなぎ、紙面を組み替えられる
(`/session/[id]/mcp`、`mcp/reader-server.ts`。置き場は D1。未公開)。
AI Agent は、Node の直後に一時的な補足も添えられる(画面を開き直すと消える。著者のデータにも URL にも残さない)。著者の道具を、読者用の MCP に import しない。
繋がりの図の表示、Question、Query、動的な再構成、永続化などは未実装(最新の状態は `docs/roadmap.md`)。
URL の設計(`/articles/[id]`、`/tags/[id]`)は仮のもので、Query が決まってから見直す。
読者は、記事やタグのページを読んだまま、段落を除く・足す・絞ることができる(`src/lib/components/Paper.svelte`、`src/lib/composition.ts`)。
結果は URL の `?n=` に残る(書き方は仮)。`/compose` は、どの記事にも属さない紙面で、同じ部品を使う。著者の記事を作る機能ではない。
