import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/**
 * ログインしていなくても使える窓口に付ける（docs/機能定義書/01_新規登録とログイン.md 4.5 の表のものだけ）。
 * 付けていない窓口は、すべてログインが要る。
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
