/**
 * ログインしたあとの戻り先。自分のアプリの中の URL（/ で始まり、// や /\ で始まらない）だけを使う。
 * ほかのサイトの URL を入れられて、ログインのあとにそこへ飛ばされないようにする。
 */
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/'
  return value
}
