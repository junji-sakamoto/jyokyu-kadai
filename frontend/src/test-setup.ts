// 単体テストの前に読み込む（vitest.config.ts の setupFiles）
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/vue'
import { afterEach } from 'vitest'

// waitFor・findBy… が画面の変化を待つ時間を、決まりの1秒から3秒にする。
// パソコンが重いと、Vue が描き直すまでに1秒より長くかかり、正しく動いていても落ちることがあった（#47）。
// 待つのは画面が変わるまでのあいだだけなので、ふだんの速さは変わらない
configure({ asyncUtilTimeout: 3000 })

// jsdom の <dialog> には open しかなく、開く・閉じるの動き（showModal・close）がない（#49）。
// テストに要る分だけ、まねを用意する：開くと open が付き、閉じると close の合図を出す。
// Esc で閉じる動き（cancel の合図）は、テストの中で合図を出して確かめる
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.show = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement, returnValue?: string) {
    if (!this.open) return
    this.open = false
    if (returnValue !== undefined) this.returnValue = returnValue
    this.dispatchEvent(new Event('close'))
  }
}

// jsdom には、ファイルからブラウザの中だけの URL を作る仕組み（createObjectURL）がない（#73。写真の下見）。
// 毎回ちがう見本の URL を返すまねを用意する。放す（revokeObjectURL）ことは、テストの中で vi.spyOn で確かめる
if (typeof URL.createObjectURL !== 'function') {
  let count = 0
  URL.createObjectURL = () => `blob:test/${++count}`
  URL.revokeObjectURL = () => {}
}

// テストのたびに、描いた画面を片付ける（Vitest の globals を使っていないので、自動では片付かない。#32）
afterEach(() => {
  cleanup()
})
