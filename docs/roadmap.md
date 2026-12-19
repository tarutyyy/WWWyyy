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
- 重みから大きさへの対応は、4 段階の単純な割り当て。本格的な設計は、今後の Step で行う(時期と内容は未定)。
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

## 進行中(Step 4: 組み替えの試作と MCP)

URL の方針([model.md](model.md) の「13. URL と読者の組み替え」)を、小さな試作で確かめる段階です。
あわせて、手元の AI Agent と会話しながら紙面を組み替えられるよう、MCP を試します。
まだ、記事として保存する操作はありません(記事を作る前の段階です)。

- [x] URL の方針を記録する(Issue #45)
- [x] 組み替えの試作: 絞る・除くで紙面を作り、結果を URL にする(Issue #46)
- [x] 架空の記事をサンプルデータに追加する(Issue #47)
- [x] MCP サーバーの土台と、読む道具(Issue #48)
- [x] MCP の組み替えの道具(get_composition、narrow、exclude、add。Issue #53)
- [ ] 権限の方針と「繋げる」の意味を決めて記録する(Issue #55)
- [ ] MCP に著者モードを作り、道具を権限で出し分ける(Issue #56)
- [ ] 著者モードに、Node を作る道具を足す(Issue #57)
- [ ] 著者モードに、Node を繋げる(Edge を作る)道具を足す(Issue #58)
- [ ] AI Agent と会話して確かめ、結果を記録する(Issue #59)

MCP は、まず、著者の手元で動かします。読者の AI Agent が使える形(公開)は、そのあとです。
書き込みの道具(作る・繋げる)は、著者モードのときだけ現れ、試作用の別ファイルに書きます。実データは書き換えません。

## 最終的な目標(構想・未実装)

このサイトで、最終的に次のことができる状態を目指します。作業の計画ではなく、Step を進める向きを示す目標です。
実現の順序や、各 Step への分解は、未定です(Query、Rearrangement、AI Agent の接続などを決めてから)。

1. 読者が、著者が公開した記事(Article)を開く。
2. 読者が、記事を読み、内容について考える。
3. 読者が、必要に応じて、自身の AI Agent を接続する。
4. 読者が、AI Agent に、情報の追加や構成の変更を指示する。
5. AI Agent が、グラフを探索する(新しい関係は作らない)。
6. AI Agent が、構成(Rearrangement)を変更する。
7. 変更が、ブラウザにリアルタイムで反映される。
8. 読者が、必要に応じて、追加の情報を探索する。
9. 読者が、いつでも著者の記事に戻れる。

## 今後の予定

順番は目安です。

1. ~~Cloudflare Workers へのデプロイ~~ — `workers.dev` には実施済み(`pnpm run deploy`)。
2. ~~独自ドメインの設定~~ — `www.tarutyyy.boo` を `cloudflare.config.ts` で設定し、デプロイ済み(下の「独自ドメインの調査結果」)。
   `tarutyyy.boo` 本体は使わず、サブドメインで運用する。
3. ~~アクセスカウンターの検討~~ — **凍結**。やるとしても、かなり先。(Workers + D1 が候補だった。カウント方法は未定)
4. **文字遷移エンジンの技術検証** — 下の PoC を順に進める。
5. **記事の作り方** — 著者が Node・Edge・Arrangement を書く方法と、その支援(未定。Markdown からは生成しない)。Step 4 で、MCP を使った組み替えを試す。
6. **扉ページと目次** — 扉ページは検索欄とタグクラウドで入る。目次にするかは、Query や URL と一緒に決める(未定)。
7. **本格的なサイトの構築**

## 独自ドメインの調査結果

`cf` の公式ドキュメント(Programmatic configuration、Custom Domains)で確認した内容です。下の「結果」は、実際にデプロイして確かめた内容です。

- `cloudflare.config.ts` の `worker.domains` に、ドメイン名の文字列の配列を書く。文字列は本番のトラフィック用。
  設定は、デプロイの時に適用される。
- `domains` を書くと、`workers.dev` の URL は、既定で無効になる(`workersDev` の既定値が `false` になる)。残したいときは `workersDev: true` を明示する。
- 前提は、Cloudflare に有効な zone(`tarutyyy.boo`)があること。
  同じホスト名に、既存の CNAME レコードがあると作れない。
- 作成すると、そのホスト名の証明書(Advanced Certificate)が、zone に自動で作られる。削除しても、証明書は自動では消えない。
- Custom Domain はワイルドカードに対応しない。ホスト名が完全に一致した時だけ、Worker が呼ばれる。
  `tarutyyy.boo`(www なし)を使うなら、別に設定が必要。

**結果(2026-12-19):** 次の `cloudflare.config.ts` をリポジトリに置き、`pnpm run deploy` で本番にデプロイした。

```ts
worker: { name: 'wwwyyy', compatibilityDate: '2026-12-08', domains: ['www.tarutyyy.boo'], workersDev: false }
```

- デプロイの出力に `www.tarutyyy.boo (custom domain)` と表示された。
- デプロイ後も `https://www.tarutyyy.boo` と記事ページは、応答コード 200 のままで、止まらなかった。
- ダッシュボードで作った設定がある状態でも、問題なく適用できた(重なりの不具合は起きなかった)。
- `workers.dev` のアドレスは、使わない(`workersDev: false`)。開くと、以前から 404 が返っていた。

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
- `staging` ブランチは作成済み。
