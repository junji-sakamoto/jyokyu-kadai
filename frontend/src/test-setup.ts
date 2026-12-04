// 単体テストの前に読み込む（vitest.config.ts の setupFiles）
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/vue'
import { afterEach } from 'vitest'

// waitFor・findBy… が画面の変化を待つ時間を、決まりの1秒から3秒にする。
// パソコンが重いと、Vue が描き直すまでに1秒より長くかかり、正しく動いていても落ちることがあった（#47）。
// 待つのは画面が変わるまでのあいだだけなので、ふだんの速さは変わらない
configure({ asyncUtilTimeout: 3000 })

// テストのたびに、描いた画面を片付ける（Vitest の globals を使っていないので、自動では片付かない。#32）
afterEach(() => {
  cleanup()
})
