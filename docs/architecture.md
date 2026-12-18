# アーキテクチャ

実装済みのものと、構想段階のものを区別して書きます。

- **【実装済み】** 現在のコードに存在する
- **【構想】** 方針は決めているが、まだ実装していない
- **【未定】** 決まっていない

## 1. 技術構成【実装済み】

| 区分           | 技術                                               |
| -------------- | -------------------------------------------------- |
| フレームワーク | SvelteKit 3                                        |
| UI             | Svelte 5(runes)                                    |
| 言語           | TypeScript(strict)                                 |
| スタイル       | Vanilla CSS                                        |
| ビルド         | Vite                                               |
| ホスティング   | Cloudflare Workers(`@sveltejs/adapter-cloudflare`) |
| 単体テスト     | Vitest                                             |
| ブラウザテスト | Playwright(システムの Google Chrome を使用)        |
| 開発環境       | Nix Flakes + direnv(Node.js 24、pnpm)              |

導入していないもの: Tailwind CSS、UI コンポーネントライブラリ、アニメーションライブラリ、Rust / WASM。

## 2. 選定の理由

### SvelteKit

Astro、React、Next.js、SolidJS も比較しました。当初は Astro が有力でしたが、次の理由で SvelteKit にしました。

- ページ遷移のライフサイクルを制御しやすい(`onNavigate` など)。
- HTML や CSS との親和性が高い。
- 静的生成と動的な Web アプリケーションを共存させられる。
- 将来、個人用のツールや動的な機能を足せる。
- SvelteKit 自体の学習に価値がある。

### 静的生成(プリレンダリング)

`src/routes/+layout.ts` で `prerender = true` を指定し、全ページをビルド時に HTML にします。
SPA 的な操作感のためだけに SSR を無効化(`ssr = false`)しません。
静的に生成した HTML があれば、検索、コピー、アクセシビリティ、初回表示の速さが自然に得られます。
クライアント側ルーティングは、ハイドレーション後に SvelteKit が引き受けます。

### adapter-cloudflare(adapter-static ではなく)

どちらも、静的なページを Cloudflare から配信できます。違いは将来の拡張です。
`adapter-cloudflare` は、静的アセットの配信に加えて Worker としての処理(アクセスカウンターなど)と
D1 などのバインディングを、同じプロジェクトに同居させられます。
「記事は静的に配信し、カウンターだけ動的に処理する」構想に合うため選びました。
現時点の出力は静的なページだけなので、`adapter-static` と見た目や挙動は変わりません。

### Vanilla CSS

組版が主題のサイトなので、行長・行間・字間を直接 CSS で設計します。
ユーティリティクラスやコンポーネントライブラリは、その設計を覆い隠すため導入しません。
Svelte のコンポーネント内 `<style>` は自動でスコープされるため、素の CSS でも衝突しにくいです。

### Nix Flakes + direnv

`flake.lock` でツールのバージョンを固定し、どの環境でも同じ Node.js と pnpm を使えるようにします。
グローバルへのインストールを避けられます。

## 3. ディレクトリ構成【実装済み】

```text
src/
├── app.html             HTML の外枠(lang="ja"、theme-color)
├── app.css              全体のスタイル(色・書体の変数、リセット)
├── app.d.ts             アプリ全体の型定義(現在は空)
├── lib/                 共有コード(`#lib` で import できる)
│   ├── sprig-node.ts             Node(情報の最小単位)の型。版・著者・日時を持つ
│   ├── sprig-node-lookup.ts      ID と版から Node を引く関数と、版の検証
│   ├── version-integrity.ts      版つきの実体に共通の、版の検証と引く処理
│   ├── combination-edge.ts       Edge(複数の Node を結ぶ関係)の型
│   ├── combination-edge-integrity.ts  Edge の整合性の検証(空の端点、存在しない Node など)
│   ├── combination-edge-resolver.ts   Edge と Node を相互に引く、辿る
│   ├── arrangement.ts            Arrangement の型(骨格の部分グラフ、読み順、図の表示の有無)
│   ├── arrangement-integrity.ts  Arrangement の整合性の検証(端点の欠け、骨格と読み順のずれ)
│   ├── arrangement-resolver.ts   Arrangement を、読み順の要素に解決する
│   ├── articles.ts               JSON を読み込み、記事(Arrangement)を取得する
│   ├── tag.ts                    タグの型(Node とは別の実体)
│   ├── tag-integrity.ts          タグの整合性の検証(ID の重複、存在しない Node への参照)
│   ├── tag-resolver.ts           タグと Node を相互に引く
│   ├── tag-weight.ts             タグの重み(結びつく Node の数)の計算
│   ├── tag-search.ts             タグのあいまい検索
│   ├── tag-explore.ts            関連タグの探索
│   ├── tags.ts                   JSON を読み込み、タグを取得する
│   ├── components/               ArticleBody(Node と自前の文言の列)、TagCloud、SearchBox
│   ├── data/                     暫定のサンプルデータ(JSON)
│   └── assets/favicon.svg
└── routes/
    ├── +layout.ts       prerender = true(全ページを静的生成)
    ├── +layout.svelte   全ページ共通の外枠(CSS とファビコンの読み込み)
    ├── +page.svelte     トップページ(扉ページ。サイト名・罫線・サブタイトル・検索欄・タグクラウド)
    ├── articles/[id]/   記事ページ(URL は仮設計。静的生成)
    ├── tags/[id]/       タグページ(URL は仮設計。静的生成)
    └── *.e2e.ts         Playwright テスト
```

各ファイルの隣に、単体テスト(`*.test.ts`)を置いています。

## 4. レイヤー構造【構想】

通常のコンテンツ表示とアニメーション表示を分離します。

```text
┌─────────────────────────────┐
│       Animation Layer       │  遷移時のみ存在
├─────────────────────────────┤
│        Content Layer        │  通常の HTML
├─────────────────────────────┤
│      Background Layer       │  #f7f4ef
└─────────────────────────────┘
```

### Content Layer

通常時はセマンティックな HTML を表示します。ブラウザの組版、文字選択、コピー、
ページ内検索、スクロール、アクセシビリティをそのまま活かします。
通常時にすべての文字を個別の `span` や Svelte コンポーネントで囲むことはしません。

### Animation Layer

遷移時のみ、画面内の文字を複製したアニメーション専用のレイヤーを生成します。
文字座標、フォント、サイズ、ウェイト、字間、行間、ベースライン、色、空白、約物を、可能な限り正確に再現します。
座標の取得には Range API などを検討します。
支援技術からは隠し(`aria-hidden`)、通常のコンテンツを二重に読み上げさせません。

### 遷移のライフサイクル

1. 現在の HTML を通常表示する
2. 現在の紙面を計測する
3. Animation Layer に紙面を複製する
4. 視覚的な変化なく表示を引き渡す
5. Content Layer を新しいページへ更新する
6. 新しい紙面を計測する
7. 新旧の文字の対応付けを行う
8. 文字の移動・消滅・出現を実行する
9. 新しい紙面と同じ状態へ整列する
10. 視覚的な変化なく Content Layer へ戻す
11. Animation Layer を破棄する

## 5. 文字遷移エンジン【構想】

フレームワークから独立した TypeScript モジュールとして設計します。

```text
Transition Engine
├── Capture    DOM から文字の位置と見た目を計測する
├── Matching   新旧の文字を対応付ける
├── Planning   移動経路を計算する
├── Animation  Web Animations API で実行する
└── Cleanup    後片付けをする
```

- 対応付けと経路の計算は、可能な限り DOM に依存しない純粋な処理にします。
  これにより単体テストがしやすくなり、必要なら Web Worker や Rust + WASM に移せます。
- 画面外の文字を含む記事全文を、無条件にアニメーションの対象にはしません。
- ページの先読みやキャッシュを活用します(SvelteKit の `data-sveltekit-preload-data` など)。
- 戻る・進む操作、直接アクセス、スクロール位置、リサイズ、フォントの読み込み、
  `prefers-reduced-motion` を考慮します。
- Rust + WASM は、文字の対応付けや経路計算が実測でボトルネックになったときに検討します。

## 6. ページ構成とコンテンツ管理【構想・未定】

トップページは目次にします。将来、日記、随筆、技術記事、ソースコード、制作物、
技術的な実験、個人用ツール、リンク集などを載せる可能性があります。
分類や URL 構造は確定していません。

記事は Markdown で管理し、コンテンツと描画処理を分離したいと考えています。
Markdown の変換方法(自前で処理するか、mdsvex などを使うか)は未定です。

## 7. アクセスカウンター【構想・未定】

昔の個人ホームページにあったアクセスカウンターを、将来導入したいと考えています。
Cloudflare Workers と D1 が候補です。記事は静的に配信し、カウンターだけ動的に処理する構成を想定しています。
カウントの方法は未定です。

## 8. デプロイ【実施済み(workers.dev)】

Cloudflare Workers の `workers.dev` のアドレスに、デプロイ済みです(`pnpm run deploy`)。
方法は [README の「デプロイ」](../README.md#デプロイ) を参照してください。
独自ドメイン(`www.tarutyyy.boo`)の設定は、未実施です。

## 9. 情報モデル【方針・一部実装】

Node・Edge・Arrangement などの設計は、[model.md](model.md) に記録しています。
実装済みなのは、Node(`SprigNode`。版・著者・日時つき)、Edge(`CombinationEdge`)、Arrangement(骨格が部分グラフ)、タグです。
未実装なのは、繋がりの図の表示、Question、Query、動的な再構成です。
