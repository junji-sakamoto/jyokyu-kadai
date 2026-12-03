// 単体テストの前に読み込む（vitest.config.ts の setupFiles）
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/vue'
import { afterEach } from 'vitest'

// テストのたびに、描いた画面を片付ける（Vitest の globals を使っていないので、自動では片付かない。#32）
afterEach(() => {
  cleanup()
})
