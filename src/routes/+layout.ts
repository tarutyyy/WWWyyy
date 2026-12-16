// 全ページを静的に生成(プリレンダリング)する。
// SSRを無効化(ssr = false)はしない。将来、動的なページだけ
// `export const prerender = false` で個別に除外できる。
export const prerender = true;
