-- 性能の確かめ（docs/テスト設計/07_性能.md、#96）で、並べ直し（filesort）が見つかった3つの索引を作り直す。
-- prisma migrate dev --create-only が作った SQL は、follows の外部キーを消したまま作り直さず、
-- ほかの表にすでにある外部キーを足そうとしていたので、手で書き直した。外部キーには触らない。
-- 外部キーの列には索引が要るので、新しい索引を先に作ってから、古い索引を消す。

-- 本棚の読書中（投稿日時の新しい順）。(user_id, created_at, id) はどの一覧でも使われていなかったので置きかえる
CREATE INDEX `reviews_user_id_status_created_at_id_idx` ON `reviews`(`user_id`, `status`, `created_at` DESC, `id` DESC);
DROP INDEX `reviews_user_id_created_at_id_idx` ON `reviews`;

-- フォロワーの一覧（フォローした日時の新しい順、同じならフォローした人の ID の大きい順）
CREATE INDEX `follows_followee_id_created_at_follower_id_idx` ON `follows`(`followee_id`, `created_at` DESC, `follower_id` DESC);
DROP INDEX `follows_followee_id_created_at_idx` ON `follows`;

-- フォロー中の一覧（フォローした日時の新しい順、同じならフォローされた人の ID の大きい順）
CREATE INDEX `follows_follower_id_created_at_followee_id_idx` ON `follows`(`follower_id`, `created_at` DESC, `followee_id` DESC);
DROP INDEX `follows_follower_id_created_at_idx` ON `follows`;
