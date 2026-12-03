import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/vue'
import { createPinia } from 'pinia'
import App from '../App.vue'
import router from '../router'

describe('App', () => {
  it('見出しにアプリの名前を出し、はじめの画面（タイムライン）を開く', async () => {
    await router.push('/')
    await router.isReady()

    render(App, { global: { plugins: [createPinia(), router] } })

    expect(screen.getByRole('link', { name: '読書記録 SNS' })).toHaveAttribute('href', '/')
    expect(await screen.findByRole('heading', { level: 1, name: 'タイムライン' })).toBeInTheDocument()
  })
})
