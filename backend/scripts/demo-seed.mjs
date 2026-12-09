/**
 * 見本のデータを入れる（#118）。画面で動きを確かめたり、人に見せたりするためのもの。
 *
 * 使い方（backend フォルダで。サーバーと画面を起動しておく）：
 *   npm run demo:seed
 * 入れ先を変える（例：AWS の CloudFront のアドレス。PowerShell）：
 *   $env:DEMO_BASE_URL = 'https://xxxx.cloudfront.net'; npm run demo:seed
 *
 * - 窓口（API）を通して入れるので、写真も本物と同じ道（形式の確かめ、位置情報の削除、S3）を通る。
 *   データベースに直接は書かない。そのため、投稿の日時は入れたときの時刻になる
 * - 中身はすべて作りもの。本は著作権の切れた名作、感想は短い作りものの文、人の名前も作りもの
 * - パスワードは全員 demo-password-1。メールは <ユーザー名>@example.com
 * - もう入れてあるとき（最初のユーザーの登録が 409）は、何もせずに止まる
 */
import sharp from 'sharp';

const BASE = (process.env.DEMO_BASE_URL ?? 'http://localhost:5173').replace(/\/+$/, '');
const PASSWORD = 'demo-password-1';

/** 見本のユーザー。最後の hajimete は誰もフォローしない（「フォロー中」タブの案内が見られる） */
const USERS = [
  { username: 'hon_no_mushi', displayName: '本の虫', bio: '通勤電車で文庫本を読むのが日課です。明治・大正の小説が好き。' },
  { username: 'yomu_hana', displayName: 'はな', bio: '寝る前の30分だけ読書。短編が多めです。' },
  { username: 'shiori_k', displayName: 'しおり', bio: '気に入った一文に、しおりをはさむ派。' },
  { username: 'kotoba_tabi', displayName: 'ことばの旅人', bio: '旅先で、その土地にゆかりのある本を読みます。' },
  { username: 'bunko_neko', displayName: '文庫ねこ', bio: '猫と本と、ときどき珈琲。' },
  { username: 'yoru_dokusho', displayName: '夜の読書家', bio: '夜ふかしして一気読みしがち。' },
  { username: 'meisaku_fan', displayName: '名作ファン', bio: '教科書で出会った作品を、大人になって読み直しています。' },
  { username: 'hajimete', displayName: 'はじめての読書', bio: null },
];

/** フォロー（左の人が、右の人たちをフォローする） */
const FOLLOWS = {
  hon_no_mushi: ['yomu_hana', 'shiori_k', 'meisaku_fan'],
  yomu_hana: ['hon_no_mushi', 'bunko_neko', 'yoru_dokusho'],
  shiori_k: ['hon_no_mushi', 'kotoba_tabi'],
  kotoba_tabi: ['shiori_k', 'meisaku_fan', 'yoru_dokusho'],
  bunko_neko: ['yomu_hana', 'hon_no_mushi'],
  yoru_dokusho: ['bunko_neko', 'yomu_hana', 'kotoba_tabi', 'meisaku_fan'],
  meisaku_fan: ['hon_no_mushi', 'kotoba_tabi'],
};

const LONG_BODY = [
  '学生のころに教科書で一部だけ読んだきりだったので、あらためて最初から最後まで読みました。',
  '若いころは「先生」の態度がまわりくどく思えて、正直なところ退屈だと感じていました。けれど、いま読むと、言えないことを抱えたまま暮らす人の静けさが、とても身近に感じられます。',
  '前半の「私」と先生の交流は、ゆっくりした散歩のような時間です。何かが起こりそうで起こらない、その間合いがよく、先生の家の座敷の光や、奥さんの気配まで目に浮かびました。',
  '後半の手紙に入ると、空気が一気に変わります。ここで初めて、前半のあちこちにあった小さな違和感の理由が分かり、ページを戻って読み直しました。同じ場面でも、知ってから読むとまったく違う意味に見えるのが、この小説のすごいところだと思います。',
  '友人を出し抜いてしまったことへの後悔と、それを誰にも打ち明けられない孤独。先生は悪人ではなく、むしろまじめすぎる人なのだと感じました。だからこそ、自分を許せなかったのでしょう。',
  '読み終えてしばらく、「自分にも、言えずにしまってあることはないか」と考えてしまいました。重い話ですが、文章は平らで読みやすく、一文ずつ確かめるように読めます。',
  '時間をおいて、また読み返したい一冊です。次は、先生の奥さんの側から考えながら読んでみるつもりです。',
].join('\n\n');

/**
 * レビュー。上から順に入れるので、タイムラインでは下のものほど上に出る。
 * photo は表紙ふうの絵の色（文字はない）。helpful は参考になったを付ける人、replies は返信
 */
const REVIEWS = [
  { by: 'hon_no_mushi', bookTitle: 'こころ', author: '夏目漱石', status: 'FINISHED', rating: 5, body: LONG_BODY, photo: { color: '#2f4f3f', type: 'jpeg' }, helpful: ['yomu_hana', 'shiori_k', 'meisaku_fan', 'kotoba_tabi'], replies: [{ by: 'meisaku_fan', body: '大人になって読み返すと、本当に印象が変わりますよね。' }, { by: 'hon_no_mushi', body: 'そうなんです。奥さんの側から読むのも楽しみです。' }] },
  { by: 'yomu_hana', bookTitle: '蜘蛛の糸', author: '芥川龍之介', status: 'FINISHED', rating: 4, body: '寝る前に読める長さ。お釈迦様の静かな視線と、地獄の場面の対比がくっきりしていて、短いのに絵本を見ているようでした。', helpful: ['bunko_neko'] },
  { by: 'shiori_k', bookTitle: '檸檬', author: '梶井基次郎', status: 'FINISHED', rating: 5, body: '丸善の画本の山に、そっと檸檬を置いて帰る。それだけの話なのに、色と重さと匂いが手の中に残ります。好きな一文に、しおりを三枚はさみました。', photo: { color: '#d8b32f', type: 'png' }, helpful: ['hon_no_mushi', 'kotoba_tabi', 'yoru_dokusho'], replies: [{ by: 'kotoba_tabi', body: '京都に行ったときに読み返したくなりました。' }] },
  { by: 'kotoba_tabi', bookTitle: '銀河鉄道の夜', author: '宮沢賢治', status: 'READING', rating: 4, body: '岩手に向かう列車の中で読み始めました。窓の外が暗くなってから読むと、ジョバンニと一緒に旅をしている気分になります。まだ途中です。', photo: { color: '#1d2b5a', type: 'jpeg' }, helpful: ['shiori_k', 'yoru_dokusho'] },
  { by: 'bunko_neko', bookTitle: '吾輩は猫である', author: '夏目漱石', status: 'READING', rating: 3, body: '猫目線の語りがおかしくて、つい声に出して笑ってしまいます。ただ、話があちこちに飛ぶので、少しずつ読んでいます。うちの猫も、こんなふうに見ているのかも。', photo: { color: '#6b4a3a', type: 'png' }, helpful: ['yomu_hana', 'hon_no_mushi'], replies: [{ by: 'yomu_hana', body: '猫を飼っている人が読むと、また違って見えそうですね。' }, { by: 'bunko_neko', body: 'ときどき、こちらをじっと見ているのが気になってきました。' }] },
  { by: 'yoru_dokusho', bookTitle: '人間失格', author: '太宰治', status: 'FINISHED', rating: 4, body: '夜中に読み始めて、そのまま朝まで。重いのに、語り口が軽やかで止まりませんでした。読み終えたあと、しばらく窓の外を眺めていました。', helpful: ['bunko_neko', 'kotoba_tabi'], replies: [{ by: 'kotoba_tabi', body: '一気読みしてしまう気持ち、分かります。' }] },
  { by: 'meisaku_fan', bookTitle: '走れメロス', author: '太宰治', status: 'FINISHED', rating: 5, body: '教科書で読んだときは、ただの友情の話だと思っていました。読み直すと、メロスが途中で一度あきらめかける場面が、いちばん人間らしくて好きです。', photo: { color: '#8a2f2f', type: 'jpeg' }, helpful: ['hon_no_mushi', 'kotoba_tabi', 'yoru_dokusho', 'shiori_k', 'yomu_hana'], replies: [{ by: 'hon_no_mushi', body: 'あきらめかける場面、私も好きです。' }, { by: 'shiori_k', body: '「信じられているから走るのだ」の一文に、しおりをはさみました。' }] },
  { by: 'hon_no_mushi', bookTitle: '坊っちゃん', author: '夏目漱石', status: 'FINISHED', rating: 4, body: '曲がったことが嫌いな主人公の、まっすぐさが気持ちいい。清とのやりとりの場面だけは、何度読んでも胸があたたかくなります。', helpful: ['meisaku_fan'] },
  { by: 'shiori_k', bookTitle: '山月記', author: '中島敦', status: 'FINISHED', rating: 5, body: '漢語の多い文章ですが、声に出して読むと驚くほどリズムがよいです。「臆病な自尊心と、尊大な羞恥心」。自分のことを言われているようでどきりとしました。', helpful: ['hon_no_mushi', 'meisaku_fan', 'yoru_dokusho'], replies: [{ by: 'meisaku_fan', body: 'あの一節は、大人になってからのほうが刺さりますね。' }] },
  { by: 'yomu_hana', bookTitle: '注文の多い料理店', author: '宮沢賢治', status: 'FINISHED', rating: 4, body: '子どものころは怖い話だと思っていましたが、いま読むとユーモアがたっぷり。扉の注文書きがだんだんおかしくなっていくところで、にやにやしてしまいました。', photo: { color: '#3d6b4f', type: 'png' }, helpful: ['bunko_neko', 'shiori_k'] },
  { by: 'kotoba_tabi', bookTitle: '高瀬舟', author: '森鴎外', status: 'FINISHED', rating: 4, body: '京都の高瀬川のほとりで読みました。舟の上の静かな会話だけで、豊かさとは何か、罪とは何かを考えさせられます。短いのに、読み終えてからが長い作品です。', helpful: ['shiori_k', 'hon_no_mushi'] },
  { by: 'bunko_neko', bookTitle: '竹取物語', author: null, status: 'READING', rating: 3, body: '作者の分からない、いちばん古い物語のひとつ。現代語訳で読んでいます。求婚者たちへの無理難題が、思っていたよりずっと容赦なくて面白いです。', helpful: ['yomu_hana'] },
  { by: 'yoru_dokusho', bookTitle: '羅生門', author: '芥川龍之介', status: 'FINISHED', rating: 3, body: '雨の夜の羅生門の暗さが、読んでいるこちらの部屋まで暗くするようでした。下人の気持ちが変わっていく一瞬の描き方がうまいです。結末は少し苦手でした。', replies: [{ by: 'yomu_hana', body: 'あの終わり方、私もずっと気になっています。' }] },
  { by: 'meisaku_fan', bookTitle: '舞姫', author: '森鴎外', status: 'READING', rating: 2, body: '文語体に苦戦中です。辞書を引きながら、一日に数ページずつ。話の筋は分かってきましたが、主人公の決断には、まだ納得できずにいます。', helpful: ['kotoba_tabi'] },
  { by: 'hon_no_mushi', bookTitle: '三四郎', author: '夏目漱石', status: 'READING', rating: 4, body: '上京した青年の戸惑いが、今の自分の新生活とも重なります。美禰子の言葉の意味を、三四郎と一緒に考えながら読んでいます。', photo: { color: '#4b5d7a', type: 'jpeg' }, helpful: ['yomu_hana', 'shiori_k'] },
  { by: 'shiori_k', bookTitle: '草枕', author: '夏目漱石', status: 'READING', rating: 3, body: '冒頭の一節があまりに有名で、ずっと読んだ気になっていました。山道を歩く画工の目で見る景色が美しいです。ゆっくり味わいたいので、急がずに読んでいます。' },
  { by: 'kotoba_tabi', bookTitle: '風の又三郎', author: '宮沢賢治', status: 'FINISHED', rating: 5, body: '風の強い日に読むと、本当に又三郎がやってきそうな気がします。子どもたちのやりとりが生き生きとしていて、方言の響きも楽しいです。', photo: { color: '#5a8aa6', type: 'png' }, helpful: ['yoru_dokusho', 'meisaku_fan', 'bunko_neko'], replies: [{ by: 'yoru_dokusho', body: '「どっどど どどうど」の始まりが大好きです。' }] },
  { by: 'bunko_neko', bookTitle: '杜子春', author: '芥川龍之介', status: 'FINISHED', rating: 5, body: 'お金持ちになったり貧乏になったりする前半はテンポがよく、後半の試練の場面で一気に引き込まれました。最後の一言が、やさしくて好きです。', helpful: ['yomu_hana', 'shiori_k', 'hon_no_mushi', 'yoru_dokusho'], replies: [{ by: 'shiori_k', body: '最後の場面、何度読んでも泣いてしまいます。' }] },
  { by: 'yoru_dokusho', bookTitle: '斜陽', author: '太宰治', status: 'READING', rating: 3, body: '没落していく家族の話なのに、かず子の言葉がどこか強くて明るい。夜にひとりで読むのにちょうどよい暗さです。' },
  { by: 'meisaku_fan', bookTitle: '鼻', author: '芥川龍之介', status: 'FINISHED', rating: 4, body: '長い鼻に悩む僧の話。周りの人の反応こそが一番こわい、という気づきは、いまのSNSにも通じる気がしました。', helpful: ['hon_no_mushi', 'bunko_neko'], replies: [{ by: 'bunko_neko', body: 'たしかに、今読むと別の怖さがありますね。' }] },
  { by: 'yomu_hana', bookTitle: 'セロ弾きのゴーシュ', author: '宮沢賢治', status: 'FINISHED', rating: 5, body: '毎晩やってくる動物たちとのやりとりが楽しくて、気づいたらゴーシュを応援していました。読み終えたら、チェロの曲が聴きたくなりました。', photo: { color: '#7a5a2f', type: 'jpeg' }, helpful: ['bunko_neko', 'kotoba_tabi', 'shiori_k'] },
  { by: 'hon_no_mushi', bookTitle: '河童', author: '芥川龍之介', status: 'READING', rating: 2, body: '河童の国の話と聞いて楽しい話を想像していたら、皮肉がたっぷりで驚きました。まだ前半ですが、少し読むのに体力が要ります。' },
];

/** ユーザーごとに Cookie を持って、窓口を呼ぶ */
class Client {
  /** @param {string} username */
  constructor(username) {
    this.username = username;
    /** @type {Map<string, string>} */
    this.cookies = new Map();
  }

  /**
   * @param {string} method
   * @param {string} path /api より後ろ
   * @param {unknown} [body] FormData か、JSON にするもの
   */
  async send(method, path, body) {
    const headers = { Origin: BASE };
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${BASE}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      this.cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
    return response;
  }

  /** 失敗したら、状態と返事の中身を添えて止める */
  async request(method, path, body) {
    const response = await this.send(method, path, body);
    if (!response.ok) throw new Error(`${this.username}：${method} ${path} が ${response.status} で失敗しました：${await response.text()}`);
    return response.status === 204 ? undefined : response.json();
  }
}

/** 文字のない、表紙ふうの絵（色の地、枠、題名の帯、丸い印）を作る */
async function coverImage(color, type) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800">
  <rect width="600" height="800" fill="${color}"/>
  <rect x="40" y="40" width="520" height="720" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="6"/>
  <rect x="110" y="170" width="380" height="26" rx="6" fill="#ffffff" fill-opacity="0.85"/>
  <rect x="160" y="220" width="280" height="18" rx="6" fill="#ffffff" fill-opacity="0.6"/>
  <circle cx="300" cy="500" r="90" fill="#ffffff" fill-opacity="0.18"/>
  <circle cx="300" cy="500" r="50" fill="#ffffff" fill-opacity="0.25"/>
  <rect x="220" y="680" width="160" height="14" rx="6" fill="#ffffff" fill-opacity="0.6"/>
</svg>`;
  const image = sharp(Buffer.from(svg));
  return type === 'png' ? image.png().toBuffer() : image.jpeg({ quality: 85 }).toBuffer();
}

async function main() {
  console.log(`入れ先：${BASE}`);
  const clients = new Map();

  console.log('== 1. ユーザーを登録し、表示名と自己紹介を入れる');
  for (const [index, user] of USERS.entries()) {
    const client = new Client(user.username);
    const response = await client.send('POST', '/auth/register', {
      username: user.username,
      email: `${user.username}@example.com`,
      password: PASSWORD,
    });
    if (response.status === 409 && index === 0) {
      console.log(`${user.username} はもう登録されています。見本のデータは入れてあるので、何もせずに止めます`);
      return;
    }
    if (!response.ok) throw new Error(`${user.username} の登録が ${response.status} で失敗しました：${await response.text()}`);
    await client.request('PATCH', '/me/profile', { displayName: user.displayName, bio: user.bio });
    clients.set(user.username, client);
  }

  console.log('== 2. フォローする');
  let follows = 0;
  for (const [from, targets] of Object.entries(FOLLOWS)) {
    for (const to of targets) {
      await clients.get(from).request('PUT', `/users/${to}/follow`);
      follows += 1;
    }
  }

  console.log('== 3. レビューを投稿し、参考になったを付け、返信する');
  let photos = 0;
  let helpfuls = 0;
  let replies = 0;
  for (const review of REVIEWS) {
    const form = new FormData();
    form.append('bookTitle', review.bookTitle);
    if (review.author) form.append('author', review.author);
    form.append('status', review.status);
    form.append('rating', String(review.rating));
    form.append('body', review.body);
    if (review.photo) {
      const type = review.photo.type;
      form.append('photo', new Blob([await coverImage(review.photo.color, type)], { type: `image/${type}` }), `cover.${type === 'png' ? 'png' : 'jpg'}`);
      photos += 1;
    }
    const saved = await clients.get(review.by).request('POST', '/reviews', form);
    for (const by of review.helpful ?? []) {
      await clients.get(by).request('PUT', `/reviews/${saved.id}/helpful`);
      helpfuls += 1;
    }
    for (const reply of review.replies ?? []) {
      await clients.get(reply.by).request('POST', `/reviews/${saved.id}/replies`, { body: reply.body });
      replies += 1;
    }
  }

  console.log('');
  console.log(`入れました：ユーザー ${USERS.length}人、レビュー ${REVIEWS.length}件（写真つき ${photos}件）、フォロー ${follows}件、参考になった ${helpfuls}件、返信 ${replies}件`);
  console.log(`ログイン：メールは <ユーザー名>@example.com（例：${USERS[0].username}@example.com）、パスワードは全員 ${PASSWORD}`);
}

await main();
