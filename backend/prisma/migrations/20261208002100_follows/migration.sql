-- 照合順序は、データ設計 2.1 の utf8mb4_0900_ai_ci にそろえる（Prisma は utf8mb4_unicode_ci で作るので、手で直した。#86）
-- 「自分をフォローできない」の CHECK 制約は付けない。MySQL では、ON DELETE CASCADE の外部キーの列を CHECK 制約に使えないため、
-- サーバーで止める（データ設計 2.6）

-- CreateTable
CREATE TABLE `follows` (
    `follower_id` BIGINT UNSIGNED NOT NULL,
    `followee_id` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `follows_followee_id_created_at_idx`(`followee_id`, `created_at` DESC),
    INDEX `follows_follower_id_created_at_idx`(`follower_id`, `created_at` DESC),
    PRIMARY KEY (`follower_id`, `followee_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- AddForeignKey
ALTER TABLE `follows` ADD CONSTRAINT `follows_follower_id_fkey` FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `follows` ADD CONSTRAINT `follows_followee_id_fkey` FOREIGN KEY (`followee_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
