import type { Page } from '@playwright/test'

/**
 * 画面の下に出るお知らせ（AppToast）。
 * role="status" は「読み込み中…」などにも付いているので、role ではなくお知らせの部品そのものを探す（#67）
 */
export const toast = (page: Page) => page.locator('.toast')
