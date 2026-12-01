# JAL そらたび修行ノート — SKY JOURNEY —

JALのFOP修行・回数修行を記録する、非公式の個人用PWAです（日本航空株式会社とは関係ありません）。
React + TypeScript + Vite + Tailwind CSS + IndexedDB（Dexie.js）+ PWA。

## いまの到達点：Phase1（タグ `skyjourney-phase1`）
- データモデル（Booking / Segment / BonusFOP / MarriottYear / YearConfig / ExtraCost / LSPEntry、全件に id・作成/更新日時・schemaVersion）
- 合計値は保存せず、記録から毎回計算（`src/domain/calc.ts`）。1区間は状態により「確定」「予約」「計上なし」のどれか1つだけに入る
- 予約登録（往復・乗継を1回で、代金は予約に1回だけ）、実績確定、搭乗済み・積算待ち、キャンセル（手数料）、欠航（払戻）
- ホーム：判定リング2つ、3段階の見込み判定、次回搭乗便、内訳・予算・単価
- JSONバックアップ／復元、永続保存の要求と結果表示、ホーム画面追加の案内、14日バックアップ催促
- schemaVersion によるデータ移行（移行・復元・全削除の前に内部スナップショット）
- デモ年度（dataset='demo' に隔離、ワンタップで削除）
- 受け入れテスト T1〜T8（`tests/phase1.test.ts`）

## 開発
```bash
npm install
npm run dev      # 開発サーバー
npm test         # Vitest（受け入れテスト）
npm run build    # 本番ビルド（dist/）
```

## 構成
```
src/domain/   型・初期設定・計算エンジン（純粋関数）
src/data/     リポジトリ層（Dexie実装）・データ移行・デモデータ
src/state/    React の状態管理（保存結果のトースト、再試行）
src/screens/  ホーム・搭乗記録・予約フォーム・記録操作・設定
src/ui/       共通部品・リング・手描き風SVG
```
保存処理は `Repository` インターフェースに分離しているので、将来 Supabase 等に置き換えるときは同じインターフェースの実装を足すだけです。

## 公開（Vercel）※実行前にオーナーの承認が必要
1. GitHub の Private リポジトリに置く
2. Vercel で「Import Project」→ リポジトリを選び、Root Directory を `skyjourney` に
3. Framework は Vite（`vercel.json` 同梱）。Build: `npm run build` / Output: `dist`

## 次のPhase
- Phase2：FOP自動計算（計算式の表示）、往復・乗継の一括登録の強化、複製・反転・一括編集、Marriott、その他ボーナス、費用分析（T9〜T14）
- Phase3：シミュレーター、統計、CSV入出力、検索・絞り込み、重複検出（T15〜T17）
- Phase4：空港スタンプラリー、LSP、紙吹雪と記念バッジ、飛行機アニメーション
