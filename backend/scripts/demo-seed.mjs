/**
 * 見本のデータを入れる（#118）。画面で動きを確かめたり、人に見せたりするためのもの。
 *
 * 使い方（backend フォルダで。サーバーと画面を起動しておく）：
 *   npm run demo:seed
 * 入れ先を変える（例：AWS の CloudFront のアドレス。PowerShell）：
 *   $env:DEMO_BASE_URL = 'https://xxxx.cloudfront.net'; npm run demo:seed
 * 続きの読み込み（20件ずつ）を試せる「たくさん」のデータを足す（#120。上のデータは残したまま足す）：
 *   npm run demo:seed:many
 *   多読家（tadoku）のレビュー50件、読者25人（reader01〜25）のフォローと返信。本の虫がいれば多読家をフォローする
 * Docker を起動し直したあと、見本の写真だけを入れ直す（#124。手元の LocalStack は止めると中身が消える）：
 *   npm run demo:photos
 *   これだけはデータベースに残っている写真の置き場所へ、写真の置き場（S3_ENDPOINT）に直接置く。何度流してもよい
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

/** 登録する。もう登録されていれば（409）false を返す */
async function register(client, username) {
  const response = await client.send('POST', '/auth/register', {
    username,
    email: `${username}@example.com`,
    password: PASSWORD,
  });
  if (response.status === 409) return false;
  if (!response.ok) throw new Error(`${username} の登録が ${response.status} で失敗しました：${await response.text()}`);
  return true;
}

async function seedBasic() {
  console.log(`入れ先：${BASE}`);
  const clients = new Map();

  console.log('== 1. ユーザーを登録し、表示名と自己紹介を入れる');
  for (const [index, user] of USERS.entries()) {
    const client = new Client(user.username);
    if (!(await register(client, user.username))) {
      if (index === 0) {
        console.log(`${user.username} はもう登録されています。見本のデータは入れてあるので、何もせずに止めます`);
        return;
      }
      throw new Error(`${user.username} がもう登録されています（途中まで入っているかもしれません）`);
    }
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

/** 「たくさん」で多読家が読む本（著作権の切れた作品）。上から順に投稿するので、下のものほどタイムラインの上に出る */
const MANY_BOOKS = [
  ['夢十夜', '夏目漱石'], ['それから', '夏目漱石'], ['門', '夏目漱石'], ['行人', '夏目漱石'], ['道草', '夏目漱石'],
  ['明暗', '夏目漱石'], ['二百十日', '夏目漱石'], ['地獄変', '芥川龍之介'], ['藪の中', '芥川龍之介'], ['トロッコ', '芥川龍之介'],
  ['芋粥', '芥川龍之介'], ['舞踏会', '芥川龍之介'], ['津軽', '太宰治'], ['富嶽百景', '太宰治'], ['女生徒', '太宰治'],
  ['ヴィヨンの妻', '太宰治'], ['駈込み訴え', '太宰治'], ['お伽草紙', '太宰治'], ['よだかの星', '宮沢賢治'], ['やまなし', '宮沢賢治'],
  ['グスコーブドリの伝記', '宮沢賢治'], ['虔十公園林', '宮沢賢治'], ['雁', '森鴎外'], ['山椒大夫', '森鴎外'], ['阿部一族', '森鴎外'],
  ['青年', '森鴎外'], ['たけくらべ', '樋口一葉'], ['にごりえ', '樋口一葉'], ['十三夜', '樋口一葉'], ['名人伝', '中島敦'],
  ['李陵', '中島敦'], ['弟子', '中島敦'], ['桜の樹の下には', '梶井基次郎'], ['Kの昇天', '梶井基次郎'], ['ごんぎつね', '新美南吉'],
  ['手袋を買いに', '新美南吉'], ['蟹工船', '小林多喜二'], ['生まれ出づる悩み', '有島武郎'], ['一房の葡萄', '有島武郎'], ['破戒', '島崎藤村'],
  ['夜明け前', '島崎藤村'], ['堕落論', '坂口安吾'], ['桜の森の満開の下', '坂口安吾'], ['武蔵野', '国木田独歩'], ['牛肉と馬鈴薯', '国木田独歩'],
  ['高野聖', '泉鏡花'], ['外科室', '泉鏡花'], ['野菊の墓', '伊藤左千夫'], ['蒲団', '田山花袋'], ['五重塔', '幸田露伴'],
];

/** 感想は、3つの文の組み合わせで作る（同じ文が続けて並ばないよう、ずらして選ぶ） */
const OPENINGS = [
  '昼休みに少しずつ読みました。', '一晩で読み終えました。', '図書館で借りて読みました。', '久しぶりに読み返しました。',
  '友だちにすすめられて読みました。', '電車の中で読みはじめました。', '休日の午後にゆっくり読みました。',
];
const MIDDLES = [
  '情景の描き方がこまやかで、場面が目に浮かびます。', '登場人物の気持ちの揺れが、静かに伝わってきます。',
  '短いのに、読み終えてからも考えさせられます。', '古い言葉づかいも、慣れるとリズムが心地よいです。',
  '思っていたより、ずっとユーモアがありました。', '結末の余韻が長く残りました。', '時代は違っても、悩みは今と同じだと感じました。',
  '一文一文が短く、読みやすかったです。', '季節の移り変わりの描写が好きです。', '後半で一気に引き込まれました。', '会話のやりとりが生き生きとしています。',
];
const CLOSINGS = [
  'また読み返したいです。', '同じ作家のほかの作品も読みたくなりました。', '感想を話せる人がいたらうれしいです。',
  '次はゆっくり時間をかけて読みます。', '人にすすめたくなる一冊です。',
];

const READER_REPLIES = [
  'この本、気になっていました。', '感想を読んで読みたくなりました。', '私も好きな作品です。', 'どの場面がいちばん好きでしたか？',
  '同じところで心に残りました。', '次はこれを読んでみます。', '読み返したくなりました。', 'すてきな感想ですね。',
];

async function seedMany() {
  console.log(`入れ先：${BASE}`);
  const tadoku = new Client('tadoku');

  console.log('== 1. 多読家を登録する');
  if (!(await register(tadoku, 'tadoku'))) {
    console.log('tadoku はもう登録されています。「たくさん」のデータは入れてあるので、何もせずに止めます');
    return;
  }
  await tadoku.request('PATCH', '/me/profile', { displayName: '多読家', bio: '年に100冊が目標です。短い感想をたくさん書きます。' });

  console.log(`== 2. 多読家がレビューを ${MANY_BOOKS.length}件 投稿する`);
  let latestId = '';
  for (const [index, [bookTitle, author]] of MANY_BOOKS.entries()) {
    const form = new FormData();
    form.append('bookTitle', bookTitle);
    form.append('author', author);
    // 10件のうち3件を読書中にする（読了35件・読書中15件）
    form.append('status', index % 10 < 3 ? 'READING' : 'FINISHED');
    form.append('rating', String((index % 5) + 1));
    form.append('body', OPENINGS[index % OPENINGS.length] + MIDDLES[(index * 3) % MIDDLES.length] + CLOSINGS[(index * 7) % CLOSINGS.length]);
    const saved = await tadoku.request('POST', '/reviews', form);
    latestId = saved.id;
  }

  const readers = Array.from({ length: 25 }, (_, i) => String(i + 1).padStart(2, '0'));
  console.log(`== 3. 読者 ${readers.length}人を登録し、多読家とフォローし合い、最新のレビューに返信する`);
  for (const [index, no] of readers.entries()) {
    const reader = new Client(`reader${no}`);
    if (!(await register(reader, `reader${no}`))) throw new Error(`reader${no} がもう登録されています（途中まで入っているかもしれません）`);
    await reader.request('PATCH', '/me/profile', { displayName: `読者${no}`, bio: null });
    await reader.request('PUT', '/users/tadoku/follow');
    await tadoku.request('PUT', `/users/reader${no}/follow`);
    await reader.request('POST', `/reviews/${latestId}/replies`, { body: `${READER_REPLIES[index % READER_REPLIES.length]}（読者${no}）` });
    if (index % 3 === 0) await reader.request('PUT', `/reviews/${latestId}/helpful`);
  }

  console.log('== 4. 本の虫がいれば、多読家をフォローする（本の虫の「フォロー中」タブにも続きが出る）');
  const honNoMushi = new Client('hon_no_mushi');
  const login = await honNoMushi.send('POST', '/auth/login', { email: 'hon_no_mushi@example.com', password: PASSWORD });
  if (login.ok) {
    await honNoMushi.request('PUT', '/users/tadoku/follow');
    console.log('本の虫が多読家をフォローしました');
  } else {
    console.log('本の虫がいないので、飛ばします（先に npm run demo:seed を流すと、ここも入る）');
  }

  console.log('');
  console.log(`入れました：多読家のレビュー ${MANY_BOOKS.length}件、読者 ${readers.length}人（多読家とフォローし合い、最新のレビューに返信 ${readers.length}件）`);
  console.log(`ログイン：tadoku@example.com、reader01@example.com など。パスワードは全員 ${PASSWORD}`);
}

/**
 * 見本の写真だけを入れ直す（#124）。手元の写真の置き場（LocalStack）は止めると中身が消えるが、
 * データベースには写真の置き場所（キー）が残る。そのキーに、投稿したときと同じ絵を置き直す。
 * データベースには書かない（レビューを直さないので「編集済み」も付かない）
 */
async function seedPhotos() {
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  if (!endpoint || !bucket) {
    console.log('S3_ENDPOINT と S3_BUCKET がないので止めます。手元の LocalStack だけが対象です（AWS の S3 は止めても消えません）');
    return;
  }
  console.log(`入れ先：${BASE}（写真の置き場 ${endpoint} の ${bucket}）`);

  const client = new Client('hon_no_mushi');
  const login = await client.send('POST', '/auth/login', { email: 'hon_no_mushi@example.com', password: PASSWORD });
  if (!login.ok) {
    console.log('見本のユーザー（hon_no_mushi）でログインできないので止めます。先に npm run demo:seed を流してください');
    return;
  }

  console.log('== 1. タイムラインから、見本の写真つきレビューを探す');
  const wanted = REVIEWS.filter((review) => review.photo);
  /** @type {Map<string, string>} 「書いた人／書籍名」→ 写真の URL */
  const urls = new Map();
  let cursor = null;
  do {
    const query = new URLSearchParams({ tab: 'all' });
    if (cursor) query.set('cursor', cursor);
    const page = await client.request('GET', `/reviews?${query}`);
    for (const review of page.items) {
      if (review.photoUrl) urls.set(`${review.user.username}／${review.bookTitle}`, review.photoUrl);
    }
    cursor = page.nextCursor;
  } while (cursor);

  console.log('== 2. 同じ絵を、写真の置き場の同じキーに置き直す');
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({
    region: process.env.AWS_REGION ?? 'ap-northeast-1',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
  });
  let restored = 0;
  for (const review of wanted) {
    const url = urls.get(`${review.by}／${review.bookTitle}`);
    if (!url) {
      console.log(`見つかりません（飛ばします）：${review.by}『${review.bookTitle}』`);
      continue;
    }
    // 写真の URL は {置き場}/{バケット}/{キー}?{署名}。キーだけを取り出す
    const key = decodeURIComponent(new URL(url).pathname).replace(`/${bucket}/`, '');
    const type = review.photo.type;
    await s3.send(
      new PutObjectCommand({ Bucket: bucket, Key: key, Body: await coverImage(review.photo.color, type), ContentType: `image/${type}` }),
    );
    restored += 1;
  }

  console.log('');
  console.log(`写真を入れ直しました：${restored}件（見本の写真つきレビュー ${wanted.length}件のうち）`);
}

const mode = process.argv.includes('--photos') ? seedPhotos : process.argv.includes('--many') ? seedMany : seedBasic;
await mode();
