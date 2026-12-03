/*
 * 読書記録 SNS 画面モック
 *
 * HTML、CSS、JavaScript だけで、画面の見た目と動きを確かめるための見本（中級の mock/ を手本にした。#18）。
 * サーバーもデータベースも使わない。データはこのファイルの中の見本だけで、保存しない。
 * 画面の番号（S-1〜S-9）は docs/画面設計.md、機能の番号（F-xx）は docs/機能一覧.md に合わせている。
 */
'use strict';

// ===================================================================
// 決まり（docs/機能一覧.md 3.2、docs/画面設計.md 13章）
// ===================================================================
const LIMIT = {
  title: 100,
  author: 50,
  body: 1000,
  reply: 280,
  displayName: 50,
  bio: 160,
  username: 20,
  email: 255,
};
const WARN = { body: 50, reply: 20 }; // 残りがこれ以下になったら色を変える
const PAGE_SIZE = 20;                 // 一覧は20件ずつ
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MOCK_PASSWORD = 'password123';
const STATUS_LABEL = { READING: '読書中', FINISHED: '読了' };

// ===================================================================
// 見本のデータ
// ===================================================================
const NOW = Date.now();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** 本の表紙の代わりの画像（色の付いた図形） */
function samplePhoto(color, label) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='800'>`
    + `<rect width='100%' height='100%' fill='${color}'/>`
    + `<rect x='60' y='60' width='480' height='680' fill='none' stroke='rgba(255,255,255,0.6)' stroke-width='6'/>`
    + `<text x='50%' y='45%' font-size='48' text-anchor='middle' fill='#fff' font-family='sans-serif'>${label}</text>`
    + `<text x='50%' y='85%' font-size='28' text-anchor='middle' fill='rgba(255,255,255,0.8)' font-family='sans-serif'>（見本の写真）</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const users = [
  { id: 1, username: 'yamada_taro', displayName: '山田太郎', email: 'yamada@example.com', bio: '小説とビジネス書を交互に読んでいます。\n月に4冊が目標。', createdAt: NOW - 40 * DAY },
  { id: 2, username: 'suzuki', displayName: '鈴木花子', email: 'suzuki@example.com', bio: '技術書を中心に読んでいます。スクールの受講生です。', createdAt: NOW - 35 * DAY },
  { id: 3, username: 'sato_k', displayName: '佐藤健', email: 'sato@example.com', bio: '日本の近代文学が好き。', createdAt: NOW - 20 * DAY },
  { id: 4, username: 'tanaka', displayName: '田中みどり', email: 'tanaka@example.com', bio: '', createdAt: NOW - 10 * DAY },
  { id: 5, username: 'takahashi', displayName: '高橋', email: 'takahashi@example.com', bio: '昨日はじめました。読書仲間を探しています。とても長い自己紹介を書くと、フォローの一覧では2行までで省かれます。その確かめのための見本の文章です。', createdAt: NOW - 1 * DAY },
];
users.forEach((u) => { u.password = MOCK_PASSWORD; });

/** フォロー：キーは「フォローする人:フォローされる人」、値はフォローした日時 */
const follows = new Map([
  ['1:2', NOW - 30 * DAY],
  ['2:1', NOW - 29 * DAY],
  ['2:3', NOW - 15 * DAY],
  ['3:1', NOW - 12 * DAY],
  ['4:2', NOW - 8 * DAY],
  ['1:3', NOW - 3 * DAY],
]);

const LONG_BODY = '大人になってから読むと、まったく違う本に見えた。\n'
  + '子どものころは、王子さまが星をめぐる冒険の話だと思っていた。\n'
  + '今読むと、出てくる大人たちの一人ひとりが、自分のどこかに似ていて苦しい。\n'
  + '数字ばかり気にする実業家、命令したいだけの王さま。\n'
  + 'キツネの「大切なものは目に見えない」という言葉は、昔より重く感じる。\n'
  + '仕事に追われている人ほど、一度読み返してほしい一冊です。\n'
  + '（一覧では5行までで省き、「続きを読む」でレビュー詳細を開きます）';

// [書いた人, 書籍名, 著者, 星, ステータス, 感想, 何日前に書いたか, 何日前に読了したか, 写真の色, 何日前に直したか]
const reviewSeeds = [
  [1, '星の王子さま', 'サン＝テグジュペリ', 4, 'FINISHED', LONG_BODY, 3 * MIN, 2 * DAY, '#3949ab', null],
  [2, 'リーダブルコード', 'ダスティン・ボズウェル', 3, 'READING', '半分まで読んだ。名前の付け方の章がよい。', 1 * HOUR, null, null, 0.5 * HOUR],
  [3, 'こころ', '夏目漱石', 5, 'FINISHED', '「先生」の手紙の章は、何度読んでも息が詰まる。', 5 * HOUR, 5 * HOUR, '#6d4c41', null],
  [4, '吾輩は猫である', '夏目漱石', 3, 'READING', '猫の目から見た人間たちがおかしい。長いのでゆっくり読む。', 1 * DAY, null, null, null],
  [2, 'テスト駆動開発', 'ケント・ベック', 4, 'FINISHED', '最初の章を手を動かしながら読むと、考え方が体に入る。', 1.5 * DAY, 1 * DAY, '#00897b', null],
  [1, '坊っちゃん', '夏目漱石', 4, 'FINISHED', 'テンポがよく、一気に読めた。', 2 * DAY, 2 * DAY, null, null],
  [3, '羅生門', '芥川龍之介', 4, 'FINISHED', '短いのに、読み終えたあとずっと考えてしまう。', 3 * DAY, 3 * DAY, null, null],
  [5, '銀河鉄道の夜', '宮沢賢治', 5, 'READING', '寝る前に少しずつ読んでいます。', 3.5 * DAY, null, '#283593', null],
  [2, '達人プログラマー', '', 4, 'READING', '著者を空にした見本です（著者は空でもよい）。', 4 * DAY, null, null, null],
  [1, '人を動かす', 'デール・カーネギー', 3, 'FINISHED', '当たり前のことが書いてあるが、できていないことばかり。', 5 * DAY, 4 * DAY, null, null],
  [4, '雪国', '川端康成', 2, 'FINISHED', '景色の描き方はきれいだが、話の筋は自分には合わなかった。', 6 * DAY, 6 * DAY, null, null],
  [3, '走れメロス', '太宰治', 4, 'FINISHED', '中学の教科書以来。大人になると王の気持ちもわかる。', 7 * DAY, 7 * DAY, null, null],
  [1, '7つの習慣', 'スティーブン・R・コヴィー', 5, 'READING', '第2の習慣まで。メモを取りながら読んでいる。', 8 * DAY, null, '#c62828', null],
  [2, 'プログラミング TypeScript', '', 4, 'FINISHED', '型の考え方が整理できた。', 9 * DAY, 8 * DAY, null, null],
  [3, '人間失格', '太宰治', 3, 'FINISHED', '重い。けれど読む手が止まらない。', 10 * DAY, 9 * DAY, null, null],
  [4, '注文の多い料理店', '宮沢賢治', 4, 'FINISHED', '子どもに読み聞かせた。最後の場面で大喜び。', 11 * DAY, 11 * DAY, '#ef6c00', null],
  [1, '思考の整理学', '外山滋比古', 4, 'FINISHED', '寝かせる、という考え方がよかった。', 12 * DAY, 12 * DAY, null, null],
  [2, 'ドメイン駆動設計入門', '', 3, 'READING', '例がわかりやすい。', 13 * DAY, null, null, null],
  [3, '舞姫', '森鷗外', 2, 'READING', '文語体に苦戦中。', 14 * DAY, null, null, null],
  [1, 'アルジャーノンに花束を', 'ダニエル・キイス', 5, 'FINISHED', '最後の一文で泣いた。', 15 * DAY, 15 * DAY, '#5e35b1', null],
  [4, '蜘蛛の糸', '芥川龍之介', 3, 'FINISHED', '短くて読みやすい。', 16 * DAY, 16 * DAY, null, null],
  [2, 'Clean Architecture', 'ロバート・C・マーチン', 4, 'FINISHED', '中級の課題を作り終えてから読むと、身にしみる。', 17 * DAY, 16 * DAY, null, null],
  [3, '山月記', '中島敦', 5, 'FINISHED', '「臆病な自尊心」。耳が痛い。', 18 * DAY, 18 * DAY, null, null],
  [1, '夜と霧', 'ヴィクトール・E・フランクル', 5, 'FINISHED', '何年かおきに読み返したい。', 19 * DAY, 18 * DAY, null, null],
  [4, '風の又三郎', '宮沢賢治', 3, 'READING', '方言が楽しい。', 20 * DAY, null, null, null],
  [2, 'SQL アンチパターン', '', 4, 'FINISHED', 'データ設計を書く前に読めばよかった。', 21 * DAY, 20 * DAY, '#2e7d32', null],
  [3, '檸檬', '梶井基次郎', 4, 'FINISHED', '丸善に行きたくなる。', 22 * DAY, 22 * DAY, null, null],
  [1, 'イシューからはじめよ', '安宅和人', 4, 'FINISHED', '課題の進め方を見直すきっかけになった。', 23 * DAY, 23 * DAY, null, null],
  [2, 'はじめてのアルゴリズム', '', 3, 'READING', '練習問題を解きながら。', 24 * DAY, null, null, null],
  [3, '高瀬舟', '森鷗外', 4, 'FINISHED', '短いが、考えさせられる。', 25 * DAY, 25 * DAY, null, null],
  [1, 'ノルウェイの森', '村上春樹', 3, 'READING', 'いま上巻の終わり。', 26 * DAY, null, null, null],
  [4, 'よだかの星', '宮沢賢治', 5, 'FINISHED', '短いのに、ずっと心に残る。', 27 * DAY, 27 * DAY, null, null],
];

const reviews = reviewSeeds.map(([userId, title, author, rating, status, body, ago, finishedAgo, color, editedAgo], i) => ({
  id: i + 1,
  userId,
  title,
  author,
  rating,
  status,
  body,
  photo: color ? samplePhoto(color, title) : null,
  createdAt: NOW - ago,
  finishedAt: finishedAgo == null ? null : NOW - finishedAgo,
  editedAt: editedAgo == null ? null : NOW - editedAgo,
}));

const replies = [
  { id: 1, reviewId: 1, userId: 2, body: '私も読み返してみます', createdAt: NOW - 2 * MIN },
  { id: 2, reviewId: 1, userId: 3, body: '翻訳はどれがおすすめですか？', createdAt: NOW - 1 * MIN },
  { id: 3, reviewId: 3, userId: 1, body: '高校のときに読んだきりです。', createdAt: NOW - 4 * HOUR },
  { id: 4, reviewId: 5, userId: 1, body: '気になっていた本です！', createdAt: NOW - 1 * DAY },
];

/** 参考になった：「付けた人:レビュー」 */
const helpfuls = new Set(['2:1', '3:1', '4:1', '1:3', '1:5', '3:5', '2:20']);

const nextIds = { user: users.length + 1, review: reviews.length + 1, reply: replies.length + 1 };

// ===================================================================
// 画面の状態
// ===================================================================
let me = null;                 // ログインしているユーザーの id
let redirectAfterLogin = null; // ログインの前に開こうとしていた画面
let observers = [];            // 続きの読み込みの見張り（画面を移るときに外す）

const view = document.getElementById('view');

// ===================================================================
// 小さな道具
// ===================================================================

/** 画面の中身を入れかえる。null と false（出さない部品）は飛ばす */
function show(...nodes) {
  view.replaceChildren(...nodes.flat().filter((n) => n != null && n !== false));
}

/** 要素を作る。文字は必ず文字として入れ、HTML として解釈させない（v-html を使わないのと同じ） */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'value') el.value = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

/** 文字数（全角と半角を区別しない。絵文字も1文字。前後の空白と改行を除く。機能一覧 3.2） */
const countChars = (text) => Array.from(String(text).trim()).length;

const userById = (id) => users.find((u) => u.id === id);
const userByName = (name) => users.find((u) => u.username.toLowerCase() === String(name).toLowerCase());
const reviewById = (id) => reviews.find((r) => r.id === id);
const isFollowing = (from, to) => follows.has(`${from}:${to}`);
const helpfulCount = (reviewId) => [...helpfuls].filter((k) => k.endsWith(`:${reviewId}`)).length;
const replyCount = (reviewId) => replies.filter((c) => c.reviewId === reviewId).length;
const followingIds = (userId) => [...follows.keys()].filter((k) => k.startsWith(`${userId}:`)).map((k) => Number(k.split(':')[1]));
const followerIds = (userId) => [...follows.keys()].filter((k) => k.endsWith(`:${userId}`)).map((k) => Number(k.split(':')[0]));
const byNewest = (a, b) => b.createdAt - a.createdAt || b.id - a.id;
const byFinished = (a, b) => b.finishedAt - a.finishedAt || b.id - a.id;

/** 日時の出し方（画面設計 7章） */
function relativeTime(time) {
  const diff = Date.now() - time;
  if (diff < MIN) return 'たった今';
  if (diff < HOUR) return `${Math.floor(diff / MIN)}分前`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}時間前`;
  return dateText(time);
}

function dateText(time, full = false) {
  const d = new Date(time);
  if (!full && d.getFullYear() === new Date().getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function exactTime(time) {
  const d = new Date(time);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateText(time, true)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** お知らせ（トースト）を数秒だけ出す */
let toastTimer = null;
function notify(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  // 出し直すと、あとから開いたダイアログよりも前に出る
  if (toast.matches(':popover-open')) toast.hidePopover();
  toast.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (toast.matches(':popover-open')) toast.hidePopover(); }, 2800);
}

const profileHref = (user) => `#/users/${encodeURIComponent(user.username)}`;

function userLink(user) {
  return h('a', { href: profileHref(user), class: 'user-link' },
    h('span', { class: 'display-name' }, user.displayName), ' ',
    h('span', { class: 'handle' }, `@${user.username}`));
}

/** 残りの文字数の表示 */
function counter(text, max, warn) {
  const remaining = max - countChars(text);
  let cls = 'counter';
  if (remaining < 0) cls += ' over';
  else if (remaining <= warn) cls += ' warn';
  return h('span', { class: cls }, `残り ${remaining}`);
}

/**
 * 押せないときに理由を出すボタン（画面設計 13章）。
 * - マウスを重ねると理由を出す（押せないボタンにはマウスの合図が届かないので、包んだ span に付ける）
 * - 押せないボタンを押そうとしたときも、お知らせで理由を出す（スマートフォン向け）
 * - 読み上げソフトには、見えない説明文で理由を伝える
 */
let guardSeq = 0;
function guardedButton(label, getReason, onClick, onBlocked) {
  const button = h('button', { type: 'button', class: 'button button-primary' }, label);
  const desc = h('span', { class: 'visually-hidden', id: `why-${++guardSeq}` });
  const wrap = h('span', { class: 'guard' }, button, desc);
  const update = () => {
    const reason = getReason();
    button.disabled = Boolean(reason);
    wrap.title = reason;
    desc.textContent = reason;
    if (reason) button.setAttribute('aria-describedby', desc.id); else button.removeAttribute('aria-describedby');
  };
  wrap.addEventListener('click', () => {
    const reason = getReason();
    if (reason) {
      notify(reason, true);
      if (onBlocked) onBlocked();
      return;
    }
    onClick(button);
  });
  update();
  return { wrap, button, update };
}

function fieldError(message, id) {
  return message ? h('p', { class: 'field-error', id }, message) : null;
}

/** 入力欄と、そのすぐ下のエラー（読み上げにもエラーを伝える） */
function field(labelText, control, error, { required = false } = {}) {
  const errorId = `${control.id}-error`;
  if (error) {
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', errorId);
  }
  return h('div', { class: 'field' },
    h('label', { for: control.id }, labelText, required ? h('span', { class: 'required' }, '必須') : null),
    control,
    fieldError(error, errorId));
}

/** 最初のエラーの入力欄を選んだ状態にする */
function focusFirstError(root) {
  const first = root.querySelector('[aria-invalid="true"]');
  if (first) first.focus();
}

/** ダイアログを開き、閉じたら開く前の部品へフォーカスを戻す（画面設計 4章） */
function openModal(dialog) {
  const opener = document.activeElement;
  dialog.addEventListener('close', () => {
    if (opener && opener.isConnected) opener.focus();
  }, { once: true });
  dialog.showModal();
}

// ===================================================================
// S-8 確認ダイアログ（最初は「キャンセル」を選んだ状態で開く。画面設計 12.1）
// ===================================================================
function confirmDialog(message, okLabel, danger = false) {
  const dialog = document.getElementById('confirm-dialog');
  const ok = document.getElementById('confirm-ok');
  const cancel = document.getElementById('confirm-cancel');
  document.getElementById('confirm-message').textContent = message;
  ok.textContent = okLabel;
  ok.className = `button ${danger ? 'button-danger' : 'button-primary'}`;
  return new Promise((resolve) => {
    let result = false;
    ok.onclick = () => { result = true; dialog.close(); };
    cancel.onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      ok.onclick = null;
      cancel.onclick = null;
      resolve(result);
    }, { once: true });
    openModal(dialog);
    cancel.focus();
  });
}

// ===================================================================
// 続きの読み込み（下までスクロールすると次の20件。画面設計 4章）
// ===================================================================
function pagedList(items, renderItem, { empty, end = 'これ以上はありません', container = 'div' } = {}) {
  const wrap = h('div');
  if (items.length === 0) {
    wrap.append(h('p', { class: 'empty' }, empty));
    return wrap;
  }
  const list = h(container, { class: 'paged-list' });
  const footer = h('p', { class: 'list-footer', 'aria-live': 'polite' });
  wrap.append(list, footer);
  let shown = 0;
  let loading = false;

  const showMore = () => {
    const next = items.slice(shown, shown + PAGE_SIZE);
    next.forEach((item) => list.append(renderItem(item)));
    shown += next.length;
    footer.textContent = shown >= items.length ? end : '';
  };
  showMore();
  if (shown >= items.length) return wrap;

  const observer = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting || loading || shown >= items.length) return;
    loading = true;
    footer.textContent = '読み込み中…';
    // サーバーから読んでいるつもりで、少し待つ
    setTimeout(() => {
      loading = false;
      showMore();
      if (shown >= items.length) observer.disconnect();
      else if (footer.getBoundingClientRect().top < window.innerHeight) {
        // まだ下が見えているときは、続けて読む
        observer.unobserve(footer);
        observer.observe(footer);
      }
    }, 600);
  }, { rootMargin: '0px 0px 200px 0px' });
  observer.observe(footer);
  observers.push(observer);
  return wrap;
}

// ===================================================================
// レビューの表示（S-3、S-4、S-5 で共通。画面設計 7章）
// ===================================================================
function starsView(rating) {
  return h('span', { class: 'rating' },
    h('span', { class: 'stars', role: 'img', 'aria-label': `星${rating}つ（5段階）` }, '★'.repeat(rating) + '☆'.repeat(5 - rating)),
    ' ',
    h('span', { class: 'stars-text', 'aria-hidden': 'true' }, `星${rating}つ`));
}

function statusBadge(review, detail) {
  if (review.status === 'READING') return h('span', { class: 'badge badge-reading' }, '読書中');
  return h('span', { class: 'badge badge-finished' }, `読了 ${dateText(review.finishedAt, detail)}`);
}

function isLongBody(body) {
  return Array.from(body).length > 140 || body.split('\n').length > 5;
}

function reviewCard(review, { detail = false } = {}) {
  const author = userById(review.userId);
  const mine = review.userId === me;
  const detailHref = `#/reviews/${review.id}`;

  const meta = h('div', { class: 'review-meta' },
    userLink(author), '・',
    h('span', { title: exactTime(review.createdAt) }, detail ? exactTime(review.createdAt) : relativeTime(review.createdAt)),
    review.editedAt ? ['・', h('span', { class: 'edited', title: `最後に修正：${exactTime(review.editedAt)}` }, '編集済み')] : null);

  const titleEl = detail
    ? h('h1', { class: 'book-title' }, `『${review.title}』`)
    : h('a', { href: detailHref, class: 'book-title' }, `『${review.title}』`);
  const head = h('div', {},
    titleEl,
    review.author ? h('span', { class: 'book-author' }, review.author) : null,
    h('div', { class: 'rating-line' }, starsView(review.rating), statusBadge(review, detail)));

  const alt = `『${review.title}』の写真`;
  const bodyEl = h('p', { class: `review-body${detail ? '' : ' clamp'}` }, review.body);
  let main;
  if (detail) {
    main = h('div', {}, review.photo ? h('img', { class: 'photo-full', src: review.photo, alt }) : null, bodyEl);
  } else {
    main = h('div', { class: 'review-main' },
      h('div', { class: 'review-text' },
        bodyEl,
        isLongBody(review.body) ? h('a', { href: detailHref }, '…… 続きを読む') : null),
      review.photo ? h('img', { class: 'photo-thumb', src: review.photo, alt }) : null);
  }

  const card = h('article', { class: 'card review', 'data-review-id': review.id, 'data-detail': detail ? '1' : '0' },
    meta, head, main, reviewActions(review, mine, detailHref, detail));
  return card;
}

function reviewActions(review, mine, detailHref, detail) {
  const count = helpfulCount(review.id);
  let helpful;
  if (mine) {
    // 自分のレビューには付けられない。数だけを出す（画面設計 7章、機能一覧 F-41）
    helpful = h('span', { class: 'action-static', title: '自分のレビューには付けられません' }, `👍 参考になった ${count}`);
  } else {
    const on = helpfuls.has(`${me}:${review.id}`);
    helpful = h('button', {
      type: 'button',
      class: `action${on ? ' on' : ''}`,
      'aria-pressed': on ? 'true' : 'false',
      'aria-label': on ? `参考になったを取り消す ${count}件` : `参考になった ${count}件`,
      onclick: (e) => toggleHelpful(review.id, e.currentTarget),
    }, h('span', { 'aria-hidden': 'true' }, '👍'), ` 参考になった ${count}`);
  }

  const replyLink = h('a', { href: detailHref, class: 'action', 'aria-label': `返信 ${replyCount(review.id)}件` },
    h('span', { 'aria-hidden': 'true' }, '💬'), ` ${replyCount(review.id)}`);

  const owner = mine ? h('div', { class: 'owner-buttons' },
    h('button', { type: 'button', class: 'button button-small', onclick: () => toggleStatus(review) },
      review.status === 'READING' ? '読了にする' : '読書中に戻す'),
    h('button', { type: 'button', class: 'button button-small', onclick: () => openReviewDialog(review) }, '編集'),
    h('button', { type: 'button', class: 'button button-small text-danger', onclick: () => deleteReview(review, detail) }, '削除'))
    : null;

  return h('div', { class: 'review-actions' }, helpful, replyLink, owner);
}

/** 同じレビューを出しているところを、すべて描き直す（一覧の位置は変えない） */
function refreshReview(reviewId) {
  const review = reviewById(reviewId);
  document.querySelectorAll(`[data-review-id="${reviewId}"]`).forEach((el) => {
    el.replaceWith(reviewCard(review, { detail: el.dataset.detail === '1' }));
  });
}

/** 参考になった（F-41〜F-44）。画面全体は描き直さず、ボタンだけを変える */
function toggleHelpful(reviewId, button) {
  const key = `${me}:${reviewId}`;
  if (helpfuls.has(key)) helpfuls.delete(key); else helpfuls.add(key);
  const review = reviewById(reviewId);
  const fresh = reviewActions(review, false, `#/reviews/${reviewId}`, false).firstChild;
  button.replaceWith(fresh);
  fresh.focus();
}

/** 読了にする・読書中に戻す（F-28。確かめずにすぐ変える。画面設計 7章） */
function toggleStatus(review) {
  if (review.status === 'READING') {
    review.status = 'FINISHED';
    review.finishedAt = Date.now();
    notify(`『${review.title}』を読了にしました`);
  } else {
    review.status = 'READING';
    review.finishedAt = null;
    notify(`『${review.title}』を読書中に戻しました`);
  }
  review.editedAt = Date.now();
  // 本棚では、タブの数と並びが変わるので画面ごと描き直す
  if (parseRoute().parts[0] === 'users') render(); else refreshReview(review.id);
}

/** レビューを消す（F-29） */
async function deleteReview(review, detail) {
  const ok = await confirmDialog('このレビューを削除しますか？ 返信と写真も消え、元に戻せません。', '削除する', true);
  if (!ok) return;
  reviews.splice(reviews.indexOf(review), 1);
  for (let i = replies.length - 1; i >= 0; i--) if (replies[i].reviewId === review.id) replies.splice(i, 1);
  [...helpfuls].filter((k) => k.endsWith(`:${review.id}`)).forEach((k) => helpfuls.delete(k));
  notify('レビューを削除しました');
  if (detail) location.hash = '#/';
  else if (parseRoute().parts[0] === 'users') render();
  else document.querySelectorAll(`[data-review-id="${review.id}"]`).forEach((el) => el.remove());
}

// ===================================================================
// S-9 レビューのダイアログ（作る形・編集の形。画面設計 12.2）
// ===================================================================
function checkReview(form) {
  const errors = {};
  const title = countChars(form.title);
  if (title === 0) errors.title = '書籍名を入力してください';
  else if (title > LIMIT.title) errors.title = `書籍名は${LIMIT.title}文字以内で入力してください`;
  if (countChars(form.author) > LIMIT.author) errors.author = `著者は${LIMIT.author}文字以内で入力してください`;
  if (!form.status) errors.status = 'ステータスを選んでください';
  if (!form.rating) errors.rating = '星評価を選んでください';
  const body = countChars(form.body);
  if (body === 0) errors.body = '感想を入力してください';
  else if (body > LIMIT.body) errors.body = `感想は${LIMIT.body}文字以内にしてください（今は${body}文字）`;
  return errors;
}

function openReviewDialog(review) {
  const dialog = document.getElementById('review-dialog');
  const editing = Boolean(review);
  document.getElementById('review-dialog-title').textContent = editing ? 'レビューを編集' : 'レビューを書く';
  const initial = editing
    ? { title: review.title, author: review.author, status: review.status, rating: review.rating, body: review.body, photo: review.photo }
    : { title: '', author: '', status: 'READING', rating: 0, body: '', photo: null };
  const form = { ...initial };
  let errors = {};
  let photoError = '';
  const dirty = () => Object.keys(initial).some((k) => initial[k] !== form[k]);

  const body = document.getElementById('review-dialog-body');

  const draw = (focusId) => {
    const titleInput = h('input', { id: 'rv-title', class: 'input', value: form.title, autocomplete: 'off', oninput: (e) => { form.title = e.target.value; submit.update(); } });
    const authorInput = h('input', { id: 'rv-author', class: 'input', value: form.author, autocomplete: 'off', oninput: (e) => { form.author = e.target.value; submit.update(); } });

    const statusRadios = h('div', { class: 'radio-row' }, ['READING', 'FINISHED'].map((s) => h('label', {},
      h('input', { type: 'radio', name: 'rv-status', value: s, checked: form.status === s, onchange: () => { form.status = s; submit.update(); } }),
      STATUS_LABEL[s])));
    const statusField = h('div', { class: 'field' }, h('fieldset', {}, h('legend', {}, 'ステータス', h('span', { class: 'required' }, '必須')), statusRadios), fieldError(errors.status));

    // 星評価：ラジオボタンを星の形に見せる。矢印キーでも選べる
    const starText = h('span', { class: 'stars-text', 'aria-hidden': 'true' }, form.rating ? `星${form.rating}つ` : '未選択');
    const starLabels = [];
    const starInput = h('div', { class: 'star-input' }, [1, 2, 3, 4, 5].map((n) => {
      const id = `rv-star-${n}`;
      const label = h('label', { for: id, title: `星${n}つ` }, h('span', { 'aria-hidden': 'true' }, '★'), h('span', { class: 'visually-hidden' }, `星${n}つ`));
      starLabels.push(label);
      return [h('input', {
        type: 'radio', name: 'rv-rating', id, value: n, checked: form.rating === n,
        'aria-invalid': errors.rating ? 'true' : null,
        onchange: () => { form.rating = n; paintStars(); submit.update(); },
      }), label];
    }), starText);
    const paintStars = () => {
      starLabels.forEach((l, i) => l.classList.toggle('on', i < form.rating));
      starText.textContent = form.rating ? `星${form.rating}つ` : '未選択';
    };
    paintStars();
    const ratingField = h('div', { class: 'field' }, h('fieldset', {}, h('legend', {}, '星評価', h('span', { class: 'required' }, '必須')), starInput), fieldError(errors.rating));

    const bodyCounter = h('div', { class: 'form-actions' });
    const bodyInput = h('textarea', {
      id: 'rv-body', class: 'textarea', rows: 6, value: form.body,
      oninput: (e) => { form.body = e.target.value; bodyCounter.replaceChildren(counter(form.body, LIMIT.body, WARN.body)); submit.update(); },
    });
    bodyInput.value = form.body;
    bodyCounter.append(counter(form.body, LIMIT.body, WARN.body));

    const fileInput = h('input', { type: 'file', accept: PHOTO_TYPES.join(','), hidden: true });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      if (!PHOTO_TYPES.includes(file.type)) { photoError = '写真は JPEG、PNG、WebP のどれかにしてください'; draw(); return; }
      if (file.size > MAX_PHOTO_BYTES) { photoError = '写真は5MBまでです'; draw(); return; }
      photoError = '';
      form.photo = URL.createObjectURL(file);
      draw('rv-photo-button');
    });
    const photoField = h('div', { class: 'field' },
      h('span', { class: 'field-label' }, h('strong', {}, '写真')), ' ',
      h('button', { type: 'button', id: 'rv-photo-button', class: 'button button-small', onclick: () => fileInput.click() }, form.photo ? '写真を変える' : '写真を選ぶ'),
      fileInput,
      form.photo ? h('div', { class: 'photo-preview' },
        h('img', { src: form.photo, alt: '選んだ写真' }),
        h('button', { type: 'button', class: 'button button-small', 'aria-label': '写真を外す', onclick: () => { form.photo = null; draw('rv-photo-button'); } }, '×')) : null,
      fieldError(photoError),
      h('p', { class: 'hint' }, 'JPEG、PNG、WebP。5MB まで。1枚だけ付けられます。'));

    const submit = guardedButton(editing ? '保存' : '投稿する', () => {
      const first = Object.values(checkReview(form))[0];
      return first || '';
    }, () => save(), () => { errors = checkReview(form); draw(); focusFirstError(body); });

    body.replaceChildren(
      field('書籍名', titleInput, errors.title, { required: true }),
      field('著者', authorInput, errors.author),
      statusField,
      ratingField,
      field('感想', bodyInput, errors.body, { required: true }),
      bodyCounter,
      photoField,
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'button', onclick: () => cancel() }, 'キャンセル'),
        submit.wrap));
    if (focusId) document.getElementById(focusId)?.focus();
  };

  const close = () => {
    dialog.removeEventListener('cancel', onEsc);
    dialog.close();
  };

  // キャンセル・Esc：入力していたときは S-8 で確かめる
  const cancel = async () => {
    if (dirty()) {
      const ok = await confirmDialog('入力した内容を破棄しますか？', '破棄する', true);
      if (!ok) return;
    }
    close();
  };
  const onEsc = (e) => { e.preventDefault(); cancel(); };
  dialog.addEventListener('cancel', onEsc);

  const save = () => {
    const now = Date.now();
    if (editing) {
      const wasFinished = review.status === 'FINISHED';
      Object.assign(review, {
        title: form.title.trim(), author: form.author.trim(), rating: form.rating, body: form.body.trim(), photo: form.photo, editedAt: now,
      });
      // もとから読了のまま直したときは、読了の日を変えない（画面設計 12.2）
      if (form.status === 'FINISHED' && !wasFinished) review.finishedAt = now;
      if (form.status === 'READING') review.finishedAt = null;
      review.status = form.status;
      close();
      notify('レビューを保存しました');
      if (parseRoute().parts[0] === 'users') render(); else refreshReview(review.id);
    } else {
      reviews.push({
        id: nextIds.review++, userId: me, title: form.title.trim(), author: form.author.trim(), rating: form.rating,
        status: form.status, body: form.body.trim(), photo: form.photo, createdAt: now,
        finishedAt: form.status === 'FINISHED' ? now : null, editedAt: null,
      });
      close();
      notify('レビューを投稿しました');
      if (location.hash === '#/' || location.hash === '' || location.hash.startsWith('#/?')) render();
      else location.hash = '#/';
    }
  };

  draw();
  openModal(dialog);
  document.getElementById('rv-title').focus();
}

// ===================================================================
// フォロー（F-64、F-65）
// ===================================================================
function followButton(user, onChange) {
  if (user.id === me) return null;
  const following = isFollowing(me, user.id);
  return h('button', {
    type: 'button',
    class: `button button-small${following ? '' : ' button-primary'}`,
    'aria-pressed': following ? 'true' : 'false',
    onclick: async () => {
      if (following) {
        const ok = await confirmDialog(`${user.displayName}さんのフォローを解除しますか？`, '解除する');
        if (!ok) return;
        follows.delete(`${me}:${user.id}`);
        notify(`${user.displayName}さんのフォローを解除しました`);
      } else {
        follows.set(`${me}:${user.id}`, Date.now());
        notify(`${user.displayName}さんをフォローしました`);
      }
      onChange();
    },
  }, following ? 'フォロー中' : 'フォロー');
}

function backButton() {
  return h('button', {
    type: 'button', class: 'back-link',
    onclick: () => { if (currentDepth > 0) history.back(); else location.hash = '#/'; },
  }, '← 戻る');
}

// ===================================================================
// S-1 ログイン画面（画面設計 5章）
// ===================================================================
function renderLogin(state = { email: '', password: '', error: '' }) {
  const email = h('input', { id: 'login-email', class: 'input', type: 'email', value: state.email, autocomplete: 'username' });
  const password = h('input', { id: 'login-password', class: 'input', type: 'password', value: state.password, autocomplete: 'current-password' });
  const submit = (e) => {
    e.preventDefault();
    const next = { email: email.value, password: password.value, error: '' };
    if (!next.email.trim() || !next.password) next.error = 'メールアドレスとパスワードを入力してください';
    else {
      const user = users.find((u) => u.email.toLowerCase() === next.email.trim().toLowerCase());
      if (!user || user.password !== next.password) next.error = 'メールアドレスまたはパスワードが違います';
      else { logIn(user.id); return; }
    }
    renderLogin(next);
  };
  show(h('form', { class: 'card auth', onsubmit: submit, novalidate: true },
    h('h1', {}, '読書記録 SNS'),
    field('メールアドレス', email),
    field('パスワード', password),
    state.error ? h('p', { class: 'form-error', role: 'alert' }, state.error) : null,
    h('button', { type: 'submit', class: 'button button-primary' }, 'ログイン'),
    h('p', { class: 'auth-switch' }, 'アカウントをお持ちでない方は', h('a', { href: '#/signup' }, '新規登録'))));
  email.focus();
}

// ===================================================================
// S-2 新規登録画面（画面設計 6章）
// ===================================================================
function checkSignup(f) {
  const e = {};
  const email = f.email.trim();
  if (!email) e.email = 'メールアドレスを入力してください';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > LIMIT.email) e.email = 'メールアドレスの形式が正しくありません';
  else if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) e.email = 'このメールアドレスはすでに登録されています';
  if (f.password.length < 8 || f.password.length > 72) e.password = 'パスワードは8文字以上、72文字以内で入力してください';
  else if (!/^[\x21-\x7e]+$/.test(f.password)) e.password = 'パスワードには半角の英数字と記号だけが使えます';
  if (f.confirm !== f.password) e.confirm = 'パスワードが一致しません';
  const name = f.username.trim().replace(/^@/, '');
  if (!name) e.username = 'ユーザー名を入力してください';
  else if (name.length > LIMIT.username) e.username = `ユーザー名は${LIMIT.username}文字以内で入力してください`;
  else if (!/^[A-Za-z0-9_]+$/.test(name)) e.username = 'ユーザー名には半角英数字と _ だけが使えます';
  else if (userByName(name)) e.username = 'このユーザー名はすでに使われています';
  return e;
}

function renderSignup(f = { email: '', password: '', confirm: '', username: '' }, errors = {}) {
  const input = (id, type, key, autocomplete) => h('input', { id, class: 'input', type, value: f[key], autocomplete });
  const email = input('su-email', 'email', 'email', 'email');
  const password = input('su-password', 'password', 'password', 'new-password');
  const confirm = input('su-confirm', 'password', 'confirm', 'new-password');
  const username = input('su-username', 'text', 'username', 'username');
  const submit = (e) => {
    e.preventDefault();
    const next = { email: email.value, password: password.value, confirm: confirm.value, username: username.value };
    const errs = checkSignup(next);
    if (Object.keys(errs).length) { renderSignup(next, errs); focusFirstError(view); return; }
    const name = next.username.trim().replace(/^@/, '');
    const user = { id: nextIds.user++, username: name, displayName: name, email: next.email.trim(), bio: '', password: next.password, createdAt: Date.now() };
    users.push(user);
    logIn(user.id);
    notify('アカウントを作りました');
  };
  show(h('form', { class: 'card auth', onsubmit: submit, novalidate: true },
    h('h1', {}, '新規登録'),
    field('メールアドレス', email, errors.email),
    field('パスワード', password, errors.password),
    field('パスワード（確認）', confirm, errors.confirm),
    field('ユーザー名（@ID。あとから変えられません）', username, errors.username),
    h('button', { type: 'submit', class: 'button button-primary' }, '登録する'),
    h('p', { class: 'auth-switch' }, 'アカウントをお持ちの方は', h('a', { href: '#/login' }, 'ログイン'))));
  if (!Object.keys(errors).length) email.focus();
}

// ===================================================================
// S-3 タイムライン画面（画面設計 7章）
// ===================================================================
function renderTimeline(tab) {
  const following = tab === 'following';
  const ids = new Set([me, ...followingIds(me)]);
  const list = reviews.filter((r) => !following || ids.has(r.userId)).sort(byNewest);
  const tabButton = (key, label) => h('button', {
    type: 'button', role: 'tab', class: 'tab',
    'aria-selected': (key === 'following') === following ? 'true' : 'false',
    onclick: () => { location.hash = key === 'following' ? '#/?tab=following' : '#/'; },
  }, label);

  show(
    h('div', { class: 'timeline-top' },
      h('button', { type: 'button', class: 'button button-primary', onclick: () => openReviewDialog(null) }, '✏ レビューを書く')),
    h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'タイムライン' }, tabButton('all', '全体'), tabButton('following', 'フォロー中')),
    following && followingIds(me).length === 0
      ? h('p', { class: 'card hint' }, '読書仲間をフォローすると、ここにレビューが表示されます')
      : null,
    pagedList(list, (r) => reviewCard(r), {
      empty: following ? 'まだレビューはありません' : 'まだレビューはありません。最初のレビューを書いてみましょう',
      end: 'これ以上のレビューはありません',
    }));
}

// ===================================================================
// S-4 レビュー詳細画面（画面設計 8章）
// ===================================================================
function renderReviewDetail(id, draftText = '') {
  const review = reviewById(id);
  if (!review) {
    show(backButton(), h('div', { class: 'card' }, h('p', { class: 'empty' }, 'このレビューは見つかりません')));
    return;
  }
  let text = draftText;
  const countEl = h('span', {}, counter(text, LIMIT.reply, WARN.reply));
  const replyReason = () => {
    const n = countChars(text);
    if (n === 0) return '返信を入力してください';
    if (n > LIMIT.reply) return `${LIMIT.reply}文字以内にしてください（今は${n}文字）`;
    return '';
  };
  const send = guardedButton('返信', replyReason, () => {
    replies.push({ id: nextIds.reply++, reviewId: review.id, userId: me, body: text.trim(), createdAt: Date.now() });
    notify('返信しました');
    renderReviewDetail(id);
  });
  const textarea = h('textarea', {
    id: 'reply-text', class: 'textarea', rows: 3, placeholder: '返信を入力', 'aria-label': '返信を入力',
    oninput: (e) => { text = e.target.value; countEl.replaceChildren(counter(text, LIMIT.reply, WARN.reply)); send.update(); },
  });
  textarea.value = text;

  const list = replies.filter((c) => c.reviewId === review.id).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  const replyItem = (c) => {
    const u = userById(c.userId);
    return h('div', { class: 'reply' },
      h('div', { class: 'reply-head' }, userLink(u), h('span', { class: 'handle', title: exactTime(c.createdAt) }, `・ ${relativeTime(c.createdAt)}`),
        c.userId === me ? h('button', {
          type: 'button', class: 'button button-small text-danger',
          onclick: async () => {
            const ok = await confirmDialog('この返信を削除しますか？ 元に戻せません。', '削除する', true);
            if (!ok) return;
            replies.splice(replies.indexOf(c), 1);
            notify('返信を削除しました');
            renderReviewDetail(id, text);
          },
        }, '削除') : null),
      h('p', { class: 'reply-body' }, c.body));
  };

  show(
    backButton(),
    reviewCard(review, { detail: true }),
    h('div', { class: 'card reply-form' }, textarea, h('div', { class: 'form-actions' }, countEl, send.wrap)),
    h('section', { class: 'card', 'aria-label': '返信の一覧' }, pagedList(list, replyItem, { empty: 'まだ返信はありません', end: '' })));
}

// ===================================================================
// S-5 プロフィール画面（本棚。画面設計 9章）
// ===================================================================
function renderProfile(username, shelf) {
  const user = userByName(username);
  if (!user) {
    show(backButton(), h('div', { class: 'card' }, h('p', { class: 'empty' }, 'このユーザーは見つかりません')));
    return;
  }
  const mine = reviews.filter((r) => r.userId === user.id);
  const reading = mine.filter((r) => r.status === 'READING').sort(byNewest);
  const finished = mine.filter((r) => r.status === 'FINISHED').sort(byFinished);
  const current = shelf === 'finished' || shelf === 'reading' ? shelf : (reading.length === 0 && finished.length > 0 ? 'finished' : 'reading');
  const created = new Date(user.createdAt);
  const base = profileHref(user);

  const tab = (key, label, count) => h('button', {
    type: 'button', role: 'tab', class: 'tab', 'aria-selected': current === key ? 'true' : 'false',
    onclick: () => { location.hash = `${base}?shelf=${key}`; },
  }, `${label} ${count}`);

  show(
    backButton(),
    h('section', { class: 'card' },
      h('div', { class: 'profile-head' },
        h('div', {},
          h('h1', { class: 'profile-name' }, user.displayName),
          h('span', { class: 'handle' }, `@${user.username}`),
          user.id !== me && isFollowing(user.id, me) ? h('span', { class: 'followed-by' }, 'フォローされています') : null),
        user.id === me
          ? h('a', { href: '#/settings/profile', class: 'button button-small' }, 'プロフィールを編集')
          : followButton(user, () => render())),
      user.bio ? h('p', { class: 'profile-bio' }, user.bio) : null,
      h('p', { class: 'hint' }, `${created.getFullYear()}年${created.getMonth() + 1}月から利用しています`),
      h('div', { class: 'profile-stats' },
        h('a', { href: `${base}/following` }, h('strong', {}, followingIds(user.id).length), 'フォロー中'),
        h('a', { href: `${base}/followers` }, h('strong', {}, followerIds(user.id).length), 'フォロワー'),
        h('span', {}, '読了 ', h('strong', {}, finished.length), '冊'))),
    h('div', { class: 'tabs', role: 'tablist', 'aria-label': '本棚' }, tab('reading', '読書中', reading.length), tab('finished', '読了', finished.length)),
    pagedList(current === 'finished' ? finished : reading, (r) => reviewCard(r), {
      empty: current === 'finished' ? '読了した本はありません' : '読書中の本はありません',
      end: 'これ以上のレビューはありません',
    }));
}

// ===================================================================
// S-6 プロフィール編集画面（画面設計 10章）
// ===================================================================
function renderEditProfile(f, errors = {}) {
  const user = userById(me);
  const state = f || { displayName: user.displayName, bio: user.bio };
  const name = h('input', { id: 'pe-name', class: 'input', value: state.displayName });
  const bioCount = h('div', { class: 'form-actions' }, counter(state.bio, LIMIT.bio, 20));
  const bio = h('textarea', { id: 'pe-bio', class: 'textarea', rows: 4, oninput: (e) => bioCount.replaceChildren(counter(e.target.value, LIMIT.bio, 20)) });
  bio.value = state.bio;

  const save = (e) => {
    e.preventDefault();
    const next = { displayName: name.value, bio: bio.value };
    const errs = {};
    const n = countChars(next.displayName);
    if (n === 0) errs.displayName = '表示名を入力してください';
    else if (n > LIMIT.displayName) errs.displayName = `表示名は${LIMIT.displayName}文字以内で入力してください`;
    if (Array.from(next.bio).length > LIMIT.bio) errs.bio = `自己紹介は${LIMIT.bio}文字以内で入力してください`;
    if (Object.keys(errs).length) { renderEditProfile(next, errs); focusFirstError(view); return; }
    user.displayName = next.displayName.trim();
    user.bio = next.bio;
    notify('プロフィールを保存しました');
    location.hash = profileHref(user);
  };

  show(
    backButton(),
    h('form', { class: 'card section', onsubmit: save, novalidate: true },
      h('h1', {}, 'プロフィールを編集'),
      field('表示名', name, errors.displayName, { required: true }),
      field('自己紹介', bio, errors.bio),
      bioCount,
      h('p', { class: 'hint' }, `@ID：@${user.username}　メールアドレス：${user.email}（どちらも変えられません）`),
      h('div', { class: 'form-actions' },
        h('a', { href: profileHref(user), class: 'button' }, 'キャンセル'),
        h('button', { type: 'submit', class: 'button button-primary' }, '保存'))));
  if (!Object.keys(errors).length) name.focus();
}

// ===================================================================
// S-7 フォロー中・フォロワー一覧画面（画面設計 11章）
// ===================================================================
function renderFollowList(username, kind) {
  const user = userByName(username);
  if (!user) {
    show(backButton(), h('div', { class: 'card' }, h('p', { class: 'empty' }, 'このユーザーは見つかりません')));
    return;
  }
  const keys = [...follows.entries()]
    .filter(([k]) => (kind === 'following' ? k.startsWith(`${user.id}:`) : k.endsWith(`:${user.id}`)))
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => Number(k.split(':')[kind === 'following' ? 1 : 0]));
  const base = profileHref(user);
  const tab = (key, label) => h('a', {
    href: `${base}/${key}`, role: 'tab', class: 'tab', 'aria-selected': kind === key ? 'true' : 'false', style: 'text-align:center;text-decoration:none',
  }, label);

  const row = (id) => {
    const u = userById(id);
    return h('div', { class: 'user-row' },
      h('div', {},
        userLink(u),
        u.id !== me && isFollowing(u.id, me) ? h('span', { class: 'followed-by' }, 'フォローされています') : null,
        u.bio ? h('p', { class: 'user-row-bio' }, u.bio) : null),
      followButton(u, () => render()));
  };

  show(
    backButton(),
    h('h1', {}, h('a', { href: base, class: 'user-link' }, `${user.displayName}さん`), ' ', h('span', { class: 'handle' }, `@${user.username}`)),
    h('nav', { class: 'tabs', role: 'tablist' }, tab('following', 'フォロー中'), tab('followers', 'フォロワー')),
    h('section', { class: 'card' }, pagedList(keys, row, {
      empty: kind === 'following' ? 'まだ誰もフォローしていません' : 'まだフォロワーはいません', end: '',
    })));
}

// ===================================================================
// ログインとログアウト
// ===================================================================
function logIn(userId) {
  me = userId;
  const target = redirectAfterLogin || '#/';
  redirectAfterLogin = null;
  if (location.hash === target) render(); else location.hash = target;
}

function logOut() {
  me = null;
  notify('ログアウトしました');
  location.hash = '#/login';
}

/** ユーザーを切り替える（モックだけ） */
function openSwitchDialog() {
  const dialog = document.getElementById('switch-dialog');
  document.getElementById('switch-list').replaceChildren(...users.map((u) => h('button', {
    type: 'button', class: 'button', disabled: u.id === me,
    onclick: () => { dialog.close(); me = u.id; notify(`${u.displayName}さんに切り替えました`); render(); },
  }, `${u.displayName} @${u.username}${u.id === me ? '（今のユーザー）' : ''}`)));
  document.getElementById('switch-cancel').onclick = () => dialog.close();
  openModal(dialog);
}

// ===================================================================
// 画面の切り替え（URL の # のあと）
// ===================================================================
function parseRoute() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, queryString = ''] = raw.split('?');
  const params = new URLSearchParams(queryString);
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { parts, params };
}

function updateChrome(loggedIn) {
  document.getElementById('app-header').hidden = !loggedIn;
  document.getElementById('fab').hidden = !loggedIn;
  document.getElementById('mock-switch').hidden = !loggedIn;
  if (loggedIn) document.getElementById('nav-me').href = profileHref(userById(me));
}

function render() {
  observers.forEach((o) => o.disconnect());
  observers = [];
  const { parts, params } = parseRoute();
  const publicPage = parts[0] === 'login' || parts[0] === 'signup';

  // ログインしていない人を止める（F-15）
  if (!me && !publicPage) {
    redirectAfterLogin = location.hash && location.hash !== '#/' ? location.hash : null;
    replaceHash('#/login');
    return;
  }
  // ログインしている人がログイン画面を開いたら、タイムラインへ
  if (me && publicPage) {
    replaceHash('#/');
    return;
  }

  updateChrome(Boolean(me));

  if (parts[0] === 'login') renderLogin();
  else if (parts[0] === 'signup') renderSignup();
  else if (parts.length === 0) renderTimeline(params.get('tab'));
  else if (parts[0] === 'reviews' && parts[1]) renderReviewDetail(Number(parts[1]));
  else if (parts[0] === 'users' && parts[1] && (parts[2] === 'following' || parts[2] === 'followers')) renderFollowList(parts[1], parts[2]);
  else if (parts[0] === 'users' && parts[1]) renderProfile(parts[1], params.get('shelf'));
  else if (parts[0] === 'settings' && parts[1] === 'profile') renderEditProfile();
  else show(backButton(), h('div', { class: 'card' }, h('p', { class: 'empty' }, 'このページは見つかりません')));
}

// ===================================================================
// 「← 戻る」：ひとつ前の画面がないとき（URL を直接開いたときなど）は、タイムラインへ移る（画面設計 4章）。
// 「前の画面があるか」は、このモックの中で画面を移った深さ（depth）を history.state に覚えて判断する。
// ===================================================================
let currentDepth = 0;
let replacing = false;
try { history.replaceState({ depth: 0 }, ''); } catch { /* 覚えられなくても動くようにする */ }

/** 履歴を増やさずに画面を移す（ログイン画面へのリダイレクトなど） */
function replaceHash(hash) {
  replacing = true;
  location.replace(hash);
}

function trackDepth() {
  const state = history.state;
  if (state && typeof state.depth === 'number') {
    currentDepth = state.depth; // 「戻る」「進む」で来たとき
  } else {
    if (!replacing) currentDepth += 1; // リンクで新しく来たとき
    try { history.replaceState({ depth: currentDepth }, ''); } catch { /* 何もしない */ }
  }
  replacing = false;
}

window.addEventListener('hashchange', () => {
  trackDepth();
  render();
  window.scrollTo(0, 0);
});

document.getElementById('logout-button').addEventListener('click', logOut);
document.getElementById('mock-switch').addEventListener('click', openSwitchDialog);
document.getElementById('fab').addEventListener('click', () => openReviewDialog(null));

render();
