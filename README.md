# WWWyyy

たるてぃの個人ウェブサイト(https://www.tarutyyy.boo)。

自分のためのインターネット上の空間として、文章を書き、思考を記録し、制作物を置き、
技術的な実験を行う場所です。世界観と設計思想は [docs/concept.md](docs/concept.md)、
情報モデルの設計(検討中。実装は一部のみ)は [docs/model.md](docs/model.md) を参照してください。

将来は、わざわざ訪れてくれた読者が、自身の AI Agent と対話しながら、記事の構成を組み替えられるようにすることを構想しています
(未実装。[docs/roadmap.md](docs/roadmap.md) の「最終的な目標」)。

## 現在の状態

- 実装済み(Step 1 の検証用): Node(`SprigNode`。情報の最小単位)の型、ID からの取得、記事の解決、
  記事ページ(`/articles/[id]`、静的生成)。データは暫定の JSON で、URL の設計も仮のものです
- 実装済み(Step 2 の検証用): タグ(Node とは別の実体。名前・別名・結びつける Node の ID を持つ)、
  タグと Node を相互に引く処理、タグの重み(結びつく Node の数)、あいまい検索、関連タグの探索、
  タグページ(`/tags/[id]`)。トップページは、サイト名・サブタイトル・検索欄・タグクラウド・記事の題名の一覧に作り替えています。
  タグクラウドの大きさの段階や `/tags/[id]` の URL は仮のものです
- 作業中の扱い: トップページを仕上げるまでは `staging` に置くため、X・GitHub へのリンクはトップページから外しています。
  `master` へはまだ反映していません
- 実装済み(Step 3 のモデルの移行): Node の版・著者・日時、Edge(`CombinationEdge`。複数の Node を結ぶ関係)と、
  Node との相互参照、Arrangement(骨格の部分グラフと読み順)。記事は Arrangement で表しています。画面の表示は変わっていません
- 組み替え: 記事やタグのページを読んだまま、段落を除く・足す・タグで絞ることができます(「この紙面を組み替える」)。題名と組版はそのままで、いつでも元の紙面に戻れます。結果(Node の ID と版)は URL の `?n=` に残り、その URL で同じ紙面を開けます。URL の書き方は仮のものです。どの記事にも属さない紙面は `/compose` で開きます
- 未実装: 繋がりの図の表示、Question、Query、動的な再構成、永続化、目次、文字遷移エンジン、アクセスカウンターなど(計画は [docs/roadmap.md](docs/roadmap.md))
- `workers.dev` のアドレスは使いません(`cloudflare.config.ts` で `workersDev: false`)
- 公開中: https://www.tarutyyy.boo(独自ドメイン。`cloudflare.config.ts` の `domains` で設定しています)。
  `tarutyyy.boo`(`www` なし)には何も設定しません。Workers や Tunnel を使うときは、サブドメインを作って設定します

## 技術スタック

SvelteKit 3 / Svelte 5 / TypeScript (strict) / Vanilla CSS / Vite /
Vitest / Playwright / Cloudflare Workers(adapter-cloudflare)/ Nix Flakes + direnv。
選定理由は [docs/architecture.md](docs/architecture.md) にあります。

## 開発環境

[Nix](https://nixos.org/)(flakes 有効)と [direnv](https://direnv.net/) が必要です。
Node.js 24、pnpm、wrangler(Cloudflare の CLI)は `flake.nix` が用意するので、グローバルにインストールする必要はありません。

```bash
cd WWWyyy
direnv allow        # 初回のみ。以後は cd するだけで環境が有効になる
pnpm install
```

direnv を使わない場合は、コマンドの前に `nix develop -c` を付けてください。

```bash
nix develop -c pnpm install
```

### Nix の取得が止まるとき

Nix 2.36 では、`flake.lock` の入力を初回に取得する際、ダウンロードが途中で止まることがありました。
その場合は次のコマンドで入力を直接取得してから、やり直してください。

```bash
nix flake archive --option substitute false
```

## コマンド

| コマンド             | 内容                                                                               |
| -------------------- | ---------------------------------------------------------------------------------- |
| `pnpm run dev`       | 開発サーバーを起動する(http://localhost:5173)                                      |
| `pnpm run build`     | 本番ビルド(静的生成を含む)                                                         |
| `pnpm run deploy`    | 本番ビルドして Cloudflare Workers にデプロイする(`--dry-run` を付けると送信しない) |
| `pnpm run preview`   | 本番ビルドを Cloudflare の実行環境(workerd)で確認する                              |
| `pnpm run check`     | 型チェックと Svelte のチェック                                                     |
| `pnpm run lint`      | Prettier のチェックと ESLint                                                       |
| `pnpm run format`    | Prettier で整形する                                                                |
| `pnpm run test:unit` | Vitest による単体テスト                                                            |
| `pnpm run test:e2e`  | Playwright によるブラウザテスト(build と preview を含む)                           |
| `pnpm run test`      | 単体テストと e2e テストの両方                                                      |

ローカルでテスト全体の負荷を制限するには、systemd のユーザー単位で `~/.config/systemd/user/wwwyyytests.slice` に
`[Slice]` と `CPUQuota=150%`、`MemoryMax=3G` などを各行に書き、`systemctl --user daemon-reload` を実行します。
上記のテストコマンドはこのファイルがあれば同じ slice を共有します。Playwright や Vitest の直接起動には適用されません。

e2e テストは Playwright 同梱のブラウザをダウンロードせず、システムの Google Chrome を使います。
Chrome が `google-chrome-stable` として入っていない環境では、`playwright.config.ts` の `channel` を調整してください。

## データの置き場所

データのファイルは、MCP の著者の道具で書きます。Claude Code が直接書き換えないように、`.claude/settings.json` で、`src/lib/data/` への書き込み(ファイルの編集と、そのパスを含むシェルのコマンド)の前に、必ず確認を求めます。

| 場所                    | 中身                                                                                                      | 本番に出るか |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| `src/lib/data/content/` | 本物のデータ(Node・Edge・タグ・記事)。ID は `node-1` など                                                 | 出る         |
| `src/lib/data/sample/`  | サンプルデータ(試すための架空の Node・タグ・記事)。ID は `sample-node-1` など                             | 出ない       |
| `.trial/`               | 試作用のデータ(`WWWYYY_WRITE_TO=trial` のときに著者の道具が書く。Git の管理外)。ID は `trial-node-1` など | 出ない       |

画面と MCP は、`src/lib/site-data.ts` からデータを読みます。サンプルデータを含めるかは、環境変数 `WWWYYY_SAMPLE` で決まります。

| 場面                               | サンプルデータ                                 |
| ---------------------------------- | ---------------------------------------------- |
| `pnpm run build`                   | 含めない(`WWWYYY_SAMPLE=1` のときだけ含める)   |
| `pnpm run deploy`                  | 必ず含めない(`WWWYYY_SAMPLE=0` を指定している) |
| 開発サーバー、単体テスト、MCP      | 含める(`WWWYYY_SAMPLE=0` のときだけ含めない)   |
| e2e テスト(`playwright.config.ts`) | 含める(`WWWYYY_SAMPLE=1` でビルドする)         |

ID は、置き場所ごとに印で分けています(本物のデータは印なし、サンプルは `sample-`、試作用は `trial-`)。そのため、合わせて読んでも ID がぶつかりません。
本物のデータは、本物のデータだけを参照できます(サンプルデータは本番に出ないため)。

## デプロイ

デプロイには Cloudflare の CLI `cf` を使います(開発依存に入っています)。
`cf deploy` 単体は、現時点で SvelteKit を自動認識できず(「対応していない」と終了します)、
`vite build` でビルドしたうえで `--prebuilt` を付ける形で実行しています。

```bash
pnpm exec cf auth login        # 初回のみ。ブラウザで認可する(wrangler のログインとは別)
pnpm exec cf auth whoami       # ログイン中のアカウントを確認する
pnpm run deploy --dry-run      # 送信せずに確認する
pnpm run deploy                # 実際にデプロイする
```

## MCP サーバー(試作)

手元の AI Agent(Claude Code など)が、Node・タグ・記事を読めるようにする、MCP サーバーです(`mcp/`)。
**読むだけ**で、データは書き換えません(組み替えた結果は、URL として返すだけで、保存しません)。あなたのパソコンだけで動き、Cloudflare は使いません。

| 道具              | 内容                                                                  |
| ----------------- | --------------------------------------------------------------------- |
| `list_edges`      | 著者が見いだした、Node どうしの繋がり(Edge)。Node を指定して絞れる    |
| `list_nodes`      | すべての Node の最新の版(ID・版・本文・結びつくタグ)                  |
| `list_tags`       | すべてのタグ(ID・名前・別名・結びつく Node の ID)                     |
| `list_articles`   | すべての記事(ID・タイトル・読み順。Node の版と、自前の文言)           |
| `get_article`     | 記事 1 本の全体(骨格、図の表示、本物・サンプル・試作用のどれかを含む) |
| `get_composition` | 紙面(`n` の文字列)を読む。省略すると、すべての Node の最新の版        |
| `narrow`          | タグで絞る(そのタグが結びつける Node だけが残る)                      |
| `exclude`         | Node を除く                                                           |
| `add`             | 既にある Node の最新の版を足す(`after` の直後。省略すると末尾)        |

リポジトリの `.mcp.json` に接続の設定があります。Claude Code でこのフォルダを開くと、
このサーバーを使うかどうかを尋ねられるので、許可してください。動作の確認は、次のコマンドで、
サーバーを直接起動できます(標準入出力で JSON-RPC をやり取りします)。

```bash
nix develop -c pnpm exec tsx mcp/server.ts
```

組み替えの道具は、紙面を `n` の文字列(`node-1@1,node-2@1`)で受け渡し、状態を持ちません。結果には、次の道具に渡せる文字列と、
`/compose` で開ける URL が付きます。URL の先頭は、環境変数 `WWWYYY_SITE_URL`(既定は `http://localhost:5173`)で変えられます。

### 権限と著者モード

道具は、データを変えるかどうかで、2 段階に分かれます(方針は [docs/model.md](docs/model.md) の「13. URL と読者の組み替え」)。
上の 9 つ(記事 1 本を読む `get_article` を含む)は、誰でも使える道具です。データを書き換える「著者だけの道具」(Node を作る、繋げる)は、
環境変数 `WWWYYY_AUTHOR=1` で起動したときだけ、登録されます。指定がなければ、`tools/list` にも現れません。
著者の道具は、`create_node`(新しい Node を作る)と `create_edge`(既にある Node どうしを結ぶ新しい Edge を作る)です。本物のデータに書くときに結べるのは、本物のデータの Node だけです。試作用に書くときは、サンプルの Node も結べます。存在しない Node は結べません。`create_article` は、Node を読み順に並べ、見出しやつなぎの文言を添えて、記事(Arrangement)として書きます。同じ Node は 1 回だけ、主題(省略できる)は読み順に現れる Node です。`update_article` は、試作用の記事を書き直します(指定しなかった項目は今のまま。書き直す前の版は残らず、実データの記事は書き直せません)。
`set_tag` は、名前で指したタグに、結びつける Node を指定します(同じ名前があれば置き換え、空にすると消します)。
書き込み先は、既定では本物のデータ(`src/lib/data/content/`)です。Git で管理するので、書いた内容は差分で確かめ、PR で見直してから `staging`・`master` に入れます。
環境変数 `WWWYYY_WRITE_TO=trial` で起動すると、試作用のデータ(`.trial/`。Git の管理外)に書きます。場所は `WWWYYY_CONTENT_DIR`、`WWWYYY_TRIAL_DIR` で変えられます。サンプルデータは書き換えません。
著者モードでは、作った Node が、`list_nodes` と、紙面の道具(`n` を省略した場合)に現れます。
開発サーバー(`pnpm run dev`)にも現れます。Node は `/compose`、記事は `/articles/[id]` で見られ、書き込むと、画面が自動で再読み込みされます(ビルドとテストでは、試作用のデータは読みません)。著者名は、環境変数 `WWWYYY_AUTHOR_NAME`(既定は `tarutyyy`)です。

```bash
WWWYYY_AUTHOR=1 nix develop -c pnpm exec tsx mcp/server.ts
```

### 記事を作る手順書(skill)

Claude Code で `/write-article` を実行すると、AI Agent が質問し、著者が自分の言葉で Node・関係・タグ・記事を作る手順を進めます
(`.claude/skills/write-article/SKILL.md`)。保存には `wwwyyy-author` の MCP を使います。試作用に書いたタグは、開発サーバーの画面には出ません。

## CI

プルリクエストを作ると、GitHub Actions(`.github/workflows/ci.yml`)が次の品質チェックを自動で実行します。
どれか 1 つでも失敗すると、CI が失敗します。結果は、プルリクエストの「Checks」で確認できます。

1. 依存関係のインストール(`pnpm-lock.yaml` のとおり。食い違うと失敗)
2. 型チェック(`pnpm run check`)
3. lint(`pnpm run lint`)
4. 単体テスト(`pnpm run test:unit`)
5. ビルド(`pnpm run build`)

開発環境は `flake.nix` の定義(Node.js、pnpm)を、そのまま使います。

e2e テスト(`pnpm run test:e2e`)は、CI には含めていません。システムの Google Chrome を使う設定のため、
CI の環境に合わせた設定が別に必要になります。e2e テストは、手元で実行してください。

デプロイと、ブランチの保護設定は、CI の対象外です。

## 読者の AI Agent をつなぐ

ページの下の「AI Agent をつなぐ」を押すと、その画面専用の MCP のアドレスが表示されます。
AI Agent に、HTTP の MCP サーバーとして登録すると、AI Agent が紙面を組み替えるたびに、画面の字が組み変わります。
著者のデータは変わりません。開発サーバー(`pnpm run dev`)でも、そのまま試せます。Claude Code なら、次のように登録します。

```bash
claude mcp add --transport http wwwyyy-reader <表示されたアドレス>
```

使える道具は、読む道具(上の表)と、`get_current_paper`、`show_paper`、`narrow_paper`、`exclude_from_paper`、`add_to_paper`、`add_note`、`remove_note` です。

`add_note` は、紙面にある Node の直後に、AI の書いた補足を添えます(1 つ 400 字・10 行、1 つの画面に 20 個まで)。「AI の補足」と明示し、著者の文章(明朝)と
書体(ゴシック)で分けます。その読者の画面にだけ出て、URL には残らず、画面を開き直すか、つながりを切ると消えます。読者も、補足の「消す」で消せます。

置き場には D1 を使います。設定は `cloudflare.config.ts` にあり、デプロイのときに自動で作られます(まだデプロイしていません)。

## ブランチ

`feature → staging → master` の流れを基本とします。ただし当面は開発速度を優先し、
`staging` を経由せず `master` へ直接取り込むことがあります。
