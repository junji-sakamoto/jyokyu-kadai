-- 照合順序は、データ設計 2.1 の utf8mb4_0900_ai_ci にそろえる（Prisma は utf8mb4_unicode_ci で作るので、手で直した）
-- CHECK 制約2つは、schema.prisma に書けないので手で書き足した（データ設計 2.3。#40）

-- CreateTable
CREATE TABLE `reviews` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `book_title` VARCHAR(100) NOT NULL,
    `author` VARCHAR(50) NULL,
    `rating` TINYINT UNSIGNED NOT NULL,
    `status` ENUM('READING', 'FINISHED') NOT NULL DEFAULT 'READING',
    `body` TEXT NOT NULL,
    `image_key` VARCHAR(255) NULL,
    `helpful_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `reply_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `finished_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `edited_at` DATETIME(3) NULL,

    UNIQUE INDEX `reviews_image_key_key`(`image_key`),
    INDEX `reviews_created_at_id_idx`(`created_at` DESC, `id` DESC),
    INDEX `reviews_user_id_created_at_id_idx`(`user_id`, `created_at` DESC, `id` DESC),
    INDEX `reviews_user_id_status_finished_at_id_idx`(`user_id`, `status`, `finished_at` DESC, `id` DESC),
    PRIMARY KEY (`id`),
    -- 星評価は1〜5
    CONSTRAINT `reviews_rating_check` CHECK (`rating` BETWEEN 1 AND 5),
    -- 読了のときだけ、読了にした日時がある（ステータスと日時の片方だけが変わることを防ぐ。データ設計 4.4）
    CONSTRAINT `reviews_finished_at_check` CHECK ((`status` = 'FINISHED') = (`finished_at` IS NOT NULL))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
