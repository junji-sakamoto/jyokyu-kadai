import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/**
 * アクセシビリティの確かめ（axe）。WCAG 2.1 の A と AA で調べる（docs/非機能要件.md 5章）。
 * 手元で開発用の画面（npm run dev）が動いていると、E2E はそれを使い回す。開発用の画面には
 * Vue DevTools のボタンが入り、axe に引っかかるので、DevTools の入れ物は調べない（#116。本番の画面には入らない）
 */
export const axe = (page: Page) =>
  new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('#__vue-devtools-container__')
