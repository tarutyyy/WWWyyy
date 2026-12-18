# ロードマップ

## 完了(初期セットアップ)

- [x] Nix Flakes + direnv の開発環境
- [x] SvelteKit 3(Svelte 5、TypeScript strict)のプロジェクト
- [x] ESLint / Prettier
- [x] Cloudflare Workers 向けのアダプター設定(`adapter-cloudflare`)
- [x] 全ページの静的生成(`prerender = true`)
- [x] Vitest と Playwright の最小構成(単体テストは対象がないため 0 件、e2e は 3 件)
- [x] 扉ページ(当初は Coming Soon のみ。のちに罫線を画面中央に置く配置と、X・GitHub へのリンクを追加)
- [x] ドキュメント(README、CLAUDE.md、`docs/`)
- [x] `workers.dev` へのデプロイ(`pnpm run deploy`)

## 完了(Step 1 の実装)

「記事は、スポアの組み合わせ方のひとつである」という設計を、小さな実装で確かめるための段階です。
データは暫定の JSON、処理は純粋な TypeScript で、記事は静的に生成します。

- [x] スポア(旧称: 情報コア)の型(Issue #2)
- [x] ID からスポアを取得する(Issue #3)
- [x] 記事構成の型と、サンプルの記事(Issue #4)
- [x] 記事構成を、表示順のスポアの列に解決する(Issue #5)
- [x] スポアを HTML として表示する部品(Issue #6)
- [x] 記事ページ(`/articles/[id]`)と、扉ページからの導線(Issue #7)

URL の設計は仮のものです。Query が決まってから見直します(Step 3 は、動的な再構成ではなく、モデルの移行になりました)。
コード上の名前は、Step 3 で、スポアから `SprigNode` に改めました。

## 完了(Step 2 の実装)

タグを、スポアとは別の実体として扱えることを、小さな実装で確かめる段階です。
スポアはタグを知らず、結びつきはタグだけが持ちます。

- [x] タグのデータ構造とサンプルデータ、整合性の検証(Issue #19)
- [x] タグとスポアを相互に引けるようにする(Issue #20)
- [x] タグの大きさ(重み)の計算(Issue #21)
- [x] タグのあいまい検索と、関連タグの探索(Issue #22)
- [x] 扉ページの検索欄とタグクラウド、タグページ(`/tags/[id]`)(Issue #23)

仮のものとして残している点:

- `/tags/[id]` の URL は仮のもの。Query が決まってから見直す。
- 重みから大きさへの対応は、4 段階の単純な割り当て。本格的な設計は Step 4 で行う。
- 検索欄は JavaScript が必要。タグクラウドは通常のリンクなので、JavaScript なしでも辿れる。
- 扉ページは、仕上げるまで `staging` に置く。記事・X・GitHub へのリンクは、いったん外している。

## 完了(Step 3 の実装: モデルの移行)

当初は「動的な再構成」を予定していましたが、その前に、情報モデルの概念設計を見直しました。
内容は [model.md](model.md) にまとめています。Step 3 は、その設計のうち決まった部分を、小さな実装に移す段階です。
画面の表示と URL は変えていません。

- [x] Spore を SprigNode に改名する(Issue #30)
- [x] SprigNode に版・著者・日時を持たせる(Issue #31)
- [x] CombinationEdge の型と整合性の検証(Issue #32)
- [x] Edge と Node を相互に引けるようにする(Issue #33)
- [x] Arrangement の型と整合性の検証(Issue #34)
- [x] 記事を Arrangement に移す(Issue #35)
- [x] ドキュメントを新しいモデルに合わせる(Issue #36)

まだ実装していないもの(未定のものを含む。詳しくは model.md):

- 繋がりの図の表示(`showGraph`)、Question、Query、Rearrangement、Home の表し方、URL の見直し
- 版の保存方式の最適化、Edge の述語の定義、メンバーの役割

## 今後の予定

順番は目安です。

1. ~~Cloudflare Workers へのデプロイ~~ — `workers.dev` には実施済み(`pnpm run deploy`)。
2. **独自ドメインの設定** — `www.tarutyyy.boo`。`cf` では `cloudflare.config.ts` の `worker.domains` で設定する仕様のようなので、設定方法を確認する。
3. **アクセスカウンターの検討** — Workers + D1。カウント方法は未定。
4. **文字遷移エンジンの技術検証** — 下の PoC を順に進める。
5. **記事管理システム** — Markdown から記事を生成する。
6. **目次の実装** — トップページを目次にする。
7. **本格的なサイトの構築**

## 文字遷移エンジンの検証計画

### PoC 01 — 紙面の完全な複製

文字を一切動かさず、Content Layer と Animation Layer を交互に切り替える。
肉眼で差異を認識できないことを目標にする。スクリーンショットのピクセル差分も検証する。

### PoC 02 — 文字の分離と移動

文字単位で独立して移動できることを確認する。

### PoC 03 — 文字の対応付け

新旧ページ間の共通文字を探索する。

### PoC 04 — 整列アニメーション

秩序があり、何が起きているかを理解できる、美しいモーションを追求する。

### PoC 05 — ページ遷移との統合

SvelteKit のルーティング、先読み、キャッシュと統合する。

## 運用上の決めごと

- ブランチは `feature → staging → master`。当面は開発速度を優先し、`staging` を経由しないことがある。
- `staging` ブランチは、最初のコミットを作った後に作成する。
