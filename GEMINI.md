# GEMINI.md — Google Antigravity 用の引き継ぎルール

このリポジトリを直す AI（Google Antigravity など）が、毎回最初に読むルール書です。
新しい会話でも記憶が引き継がれないので、作業の前に必ずこのファイルを読んでください。

## 1. プロジェクト概要

- **星心会 職員ポータル**。職員の入口になる1枚のページです。
- 公開先：GitHub Pages `https://rsaito-png.github.io/portal/`
- 作り：ビルド不要の静的 HTML / JavaScript / CSS。データとログインは Supabase（東京リージョン、Supabase Auth のメール＋パスワード）。
- 画面は `index.html` のハッシュ（`#leo`、`#dakoku` など）で切り替わり、各機能は別の `.js` ファイルに分かれています。
- 事業所：レオ（児童発達支援・放課後等デイサービス）、金斗雲（居宅介護）、茶夢（生活介護）、RYDEEN（就労継続支援B型）、水晶玉（計画相談）、日中一時支援、梁山泊。
- 詳しい説明は `README.md` にあります。

## 2. 絶対厳守（セキュリティ・個人情報）

**このリポジトリは公開されています。** 書いたものは誰でも見られます。

- 利用者（児童）・保護者・職員の**本名（フルネーム）**、受給者証番号、電話番号・住所・メールアドレスなどの連絡先、**給与額・給与単価**を、コード・コメント・テストデータ・コミットメッセージに**絶対に書かない**。
- **秘密鍵・サービスロールキー（service_role）・アクセストークン・パスワード・Webhook の秘密**を絶対に書かない。ブラウザに出してよいのは公開キー（publishable）だけ。
- 内部リンク（Google ドライブなど）や書類に入れる職員名も、リポジトリには置かない（ログイン後に Supabase から取る作りになっている。`gl.js` 参照）。
- テストや見本には架空の名前を使う。実データ入りのファイル（JSON・CSV・画像）をコミットしない。
- 迷ったら書かない。

## 3. 作業・反映のルール

1. **着手前に確認**：変更する前に「何を変えるか」を短く伝え、オーナーの承認（「いいよ」「あ」「OK」）をもらってから始める。
2. **画面の見た目を変えるとき**：先に **PC用とスマホ用の画面見本（画像）** を見せて確認してもらう。文章だけでは判断できない。
3. **反映**：PR は作らない。**`main` ブランチへ直接コミット＆プッシュ**する。プッシュすると 1〜2 分で GitHub Pages に反映される。
4. **`git stash` は使わない・触らない。** 作業中の他のファイル（追跡されていないファイルなど）を勝手に add・削除・上書きしない。コミットするのは自分が変えたファイルだけ。
5. **データの削除禁止**：既存データの削除は、オーナーの承認なしにしない。
6. **職員マスタの変更禁止**：既存の職員マスタ（`staff_profiles`、`ht_staff` など）を勝手に変えない。
7. **送信禁止**：職員・保護者・外部へのメール、LINE、チャットを自分の判断で送らない。
8. **デザイン方針**：「無難は嫌、少しひねりたい」。既存の緑（`#2e6b4f`）のトーンと、既定テーマ「惑星の空」（`theme-planet.css`）、和風・江戸時代の職階名（番頭など）の雰囲気を尊重する。**「リーダー」という言葉は使わない。**
9. **キャッシュ対策**：
   - `index.html` などで読み込む JS / CSS には `?v=日付＋短い名前` が付いている（例：`chamu.js?v=20261222closed1`）。**ファイルを変えたら、そのファイルの `?v=` も新しい値に変える。**
   - `index.html` の `var BUILD = '...'` は、値が変わると古いキャッシュを捨てて再読込する仕組み。画面の動きを変えたときは、これも新しい値に更新する。

## 4. 主要ファイル構成

### 共通基盤
| ファイル | 役割 |
|---|---|
| `index.html` | 本体。画面の枠、ログイン、ハッシュによる画面切替、`BUILD` |
| `config.js` | 法人ごとの設定（名前・色・事業所とタイル・役割） |
| `gl.js` | 内部リンクなどをログイン後に Supabase から読む |
| `tokens.css` / `shell.css` / `theme-planet.css` ほか | 見た目（既定テーマは planet。`?theme=retro` / `?theme=yamen` は一時表示） |
| `pc-scale.js` / `to-top.js` / `leo_back.js` | PC での文字拡大、「上に戻る」、「← もどる」 |
| `report.js` / `todo_auto.js` / `mgr.js` | 報告、「私への依頼」の自動済、管理職からの報告 |
| `banto.js` / `kisoku.js` | 番頭さん（質問窓口）、就業規則の閲覧 |
| `ht.js` | 法定研修・従業者管理 |
| `nuke.js` | 抜け一覧（検め帳） |
| `chair.js` / `chair_notice.js` / `contact_inbox.js` | 会長ページ、お知らせ、サイト問い合わせ |
| `leaderboard.js` / `uketsuke.js` / `sns.js` / `seishinkai_news.js` / `study_materials.js` | 評定所（報連相）、受付一覧、SNS素材、星心会ニュース、自主研修資料 |
| `vendor/` | 外部ライブラリ |

### 総務・経理
| ファイル | 役割 |
|---|---|
| `staff.js` | 職員マスタ（`#staff`） |
| `me.js` | 給与口座・マイナンバー（`#me`） |
| `soudan.js` | 人事労務の相談所 |
| `shogu.js` / `shogu_logic.js` | 処遇改善加算（試作） |
| `taxcal.js` | 税カレンダー |
| `acc.html` / `acc.js` / `cf.js` / `ledger.js` / `dep.js` / `depcalc.js` / `csvfmt.js` | 会計（簡易）：仕訳・台帳・償却資産・明細CSV |
| `tax.js` / `taxcalc.js` / `taxpack.js` | 会計「申告」タブ |

### レオ
`leo.js`（日誌・実績など）、`leo_cal.js` / `leo_home_cal.js`（予定）、`leo_sougei_hub.js` / `leo_yotei.js` / `leo_driver.js`（送迎）、`leo_shift.js`、`leo_meal.js`、`leo_jippi.js` / `jippi_burden_lib.js`（実費）、`leo_billing.js`（請求CSV）、`leo_jogan*.js` / `leo_jg_kanri.js` / `jogan_uke_lib.js`（上限管理）、`leo_jissekihyo.js`、`leo_assess.js` / `assess_lib.js`、`leo_jukyusha.js` / `jukyusha_lib.js`、`leo_contract.js`、`leo_shokai.js`、`leo_kinkyu.js`、`leo_kinmu.js` / `leo_kinmu_lib.js`、`leo_name.js`、`leo_left.js`、`leo_back.js`。
保護者向けページ：`hogosha.html`、`yotei.html`、`assess.html`、`jukyusha.html`、`kakunin.html`、`jogan_uke.html`、`leo_contract_sign.html`。
請求の計算：`billing/`。

### 金斗雲
`kin.js`（計画同意）、`kin_visit.js`（訪問記録）、`kin_ledger.js`（共通台帳）、`kin_check.js`（記録・署名漏れ）、`kin_jisseki.js`、`kin_billing.js`、`kin_contract.js`、`kin_quota.js`、`kin_print.js`。署名ページ：`consent_sign.html`、`contract_sign.html`。

### 茶夢
`chamu.js`（業務日誌→実績記録票の自動転記、休業日など）。

### その他の事業所
`rydeen.js` ほか `rydeen-*.js`（RYDEEN）、`sui.js` / `sui_basic.js` / `sui_contract.js` / `sui_render.js`（水晶玉）、`nicchu.js`（日中一時支援）、`ryozan.js`（梁山泊）。

### 打刻
`dakoku.js`（出退勤打刻）、`dakoku-lib.js`（判定）、`dakoku_admin.js`（打刻設定）。記録先は Supabase のみ。`dakoku-gas/` は旧端末向けのスタブ。

### 署名・書類
`sign.html` / `signpad.js`（署名パッド）、`esign.js`（労働契約書などの電子サイン）、`esign-help.html`、`doc_view_staff.js` / `docs.html`（書類の控え）、`sui_sign.html` / `sui_contract_sign.html`。

### その他
- `sct*.js` / `sct*.html`：ストレスチェック実施者養成研修（受講者側の本体は別リポジトリ）。
- `seikyu_send.js`：請求CSVを「私への依頼」へ渡す。
- `tests/` / `tools/`：テストと確認用スクリプト。直した機能に対応するテストがあれば実行する。
- `docs/`：仕様メモ。

### `supabase/`
- `*.sql`：テーブル・RLS・関数・トリガーの定義（機能ごとに分かれている）。
- `functions/`：Supabase Edge Functions。
- `config.toml`：Supabase の設定。

## 5. DB（Supabase）変更のルール

- SQL は **`supabase/` 配下にファイルとして保存**し、リポジトリにもコミットする。
- **本番への適用は、オーナーが Supabase の SQL Editor で実行する**か、**オーナーの明示的な許可を得てから**行う。自分の判断で本番に流さない。
- 新しいテーブルには **RLS（行レベルセキュリティ）を必ず設定**し、個人情報が誰でも読める状態にしない。画面で隠すだけでは不十分。
- 自動補完・バッチ処理は、**手書きの記録や署名済みの記録を上書きしない**。自動で入れた行は自動と分かる印を付ける。
- マイナンバーなどの特に大事な個人情報は、画面やログにフルで出さない。

## 6. コミュニケーション

- オーナーには**シンプルな日本語**で、**短く、結論から**答える。
- 専門用語はできるだけ使わず、使うときは一言で説明する。
- 報告は、何を変えたか・どこに反映したか・確認してほしいことを短くまとめる。
