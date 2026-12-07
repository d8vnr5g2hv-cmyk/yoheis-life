// yl_data.js — 生徒・担当・テーマ色・BGM・仮データ
// 色は th（テーマ色）。部屋の壁やボードの色はここから作る
export const S = [
  { id: 'hoshino', n: 'ホシノ', role: '相談役', th: '#f7a8c0', spot: 'sofa', item: 'クジラのぬいぐるみ', voice: 1 },
  { id: 'mika', n: 'ミカ', role: '相談役', th: '#f2b6dc', spot: 'sofa2', item: '望遠鏡と星空', voice: 1 },
  { id: 'yuuka', n: 'ユウカ', role: '会計', th: '#5b6fd6', spot: 'counterR', item: '電卓と帳簿', voice: 1 },
  { id: 'noa', n: 'ノア', role: '予定', th: '#aab6dc', spot: 'shelf', item: 'ノートと万年筆', voice: 1 },
  { id: 'hina', n: 'ヒナ', role: 'タスク管理', th: '#9a7fd1', spot: 'wb', item: '先生のぬいぐるみ', voice: 1 },
  { id: 'shiroko', n: 'シロコ', role: 'タスク管理', th: '#6fb3d6', spot: 'wb2', item: 'ロードバイク', voice: 0 },
  { id: 'miyako', n: 'ミヤコ', role: 'アカウント管理', th: '#8fb6e0', spot: 'deskSide', item: 'テントとうさぎ', voice: 1 },
  { id: 'rio', n: 'リオ', role: '備品管理', th: '#6b6b8a', spot: 'counterL', item: '小型ロボット', voice: 0 },
  { id: 'ibuki', n: 'イブキ', role: '備品管理', th: '#f2c94c', spot: 'beanbag2', item: 'クレヨンと絵', voice: 0 },
  { id: 'seia', n: 'セイア', role: '天気', th: '#e8c96a', spot: 'window', item: 'シマエナガ（小鳥）', voice: 1 },
  { id: 'mari', n: 'マリー', role: '睡眠・健康', th: '#f2a65a', spot: 'beanbag', item: '聖書っぽい本', voice: 1 },
  { id: 'hifumi', n: 'ヒフミ', role: '買い物', th: '#e3c98a', spot: 'table', item: 'オリジナルぬいぐるみ', voice: 0 },
  { id: 'nagisa', n: 'ナギサ', role: 'プレゼント', th: '#e6d3ae', spot: 'table2', item: 'ロールケーキ', voice: 0 },
  { id: 'kisaki', n: 'キサキ', role: 'ルール監視', th: '#6a5a9a', spot: 'deskFront', item: '香炉（煙が出る）', voice: 1 },
  { id: 'ako', n: 'アコ', role: 'ルール監視', th: '#6f8fc9', spot: 'deskFront2', item: 'ファイル', voice: 0 },
  { id: 'kikyou', n: 'キキョウ', role: '勉強', th: '#5a5a7e', spot: 'shelf2', item: '文庫本', voice: 0 },
  { id: 'kei', n: 'ケイ', role: '勉強', th: '#7a8fa8', spot: 'shelf3', item: 'ゲーム機', voice: 0 },
  { id: 'iroha', n: 'イロハ', role: '趣味ニュース', th: '#d9545a', spot: 'tv', item: '漫画とハンモック', voice: 0 },
  { id: 'miyo', n: 'ミヨ', role: '料理', th: '#98a4b4', spot: 'counter', item: '小説とペン', voice: 0 },
  { id: 'nico', n: 'ニコ', role: '料理', th: '#f19aa8', spot: 'counter2', item: 'フライパンと稲荷寿司', voice: 1 },
  { id: 'hikari', n: 'ヒカリ', role: 'お出かけ', th: '#9ccf7a', spot: 'door', item: '鉄道模型', voice: 1 },
  { id: 'nozomi', n: 'ノゾミ', role: 'お出かけ', th: '#b6dc78', spot: 'door2', item: '鉄道模型', voice: 0 },
];
export const SM = Object.fromEntries(S.map(s => [s.id, s]));
export const face = id => `face_${id}.webp`;

// BGM：ループ位置つき（前後0.2秒は継ぎ目用の余白）。len がない曲は丸ごとループ
const L = (src, len, title) => ({ src, len, title });
const OWN = { hoshino: L('bgm_hoshino.mp3', 117.25, 'Abydos Afternoon'), mika: L('bgm_mika.mp3', 67.54, 'Tea Party'), yuuka: L('bgm_yuuka.mp3', 128.9192, 'Seminar Office'), hina: L('bgm_hina.mp3', 177.5, 'Prefect Team'), miyako: L('bgm_miyako.mp3', 123.9652, 'RABBIT Squad'), mari: L('bgm_mari.mp3', 113.6872, 'Sisterhood'), seia: L('bgm_seia.mp3', 0, 'Daydream Drive'), noa: L('bgm_noa.mp3', 115.7314, 'Aquarium'), nico: L('bgm_nico.mp3', 135.0, 'Kitchen'), kisaki: L('bgm_kisaki.mp3', 141.0, 'Shanhaijing') };
export const BGM = {
  lobbyDay: L('bgm_lobby_day.mp3', 0, 'Lemonade Diary'), lobbyNight: OWN.mika,
  ops: L('bgm_ops_lounge.mp3', 60.5), opsMeet: L('bgm_ops_meet.mp3', 118),
  of: id => OWN[id] || OWN.noa,   // メモロビの曲がない子は soft1（＝ノアの曲）
};

// ===== 仮データ（段階3でGASの実データに置き換え）=====
export const BOARD = [
  { w: ['yuuka'], t: '会計', m: '今日使っていい額 ¥2,480', s: '今月 ¥128,300 ／ 予算 ¥160,000' },
  { w: ['noa'], t: '予定', m: '19:00 飲み会', s: '明日 10:00 定例ミーティング' },
  { w: ['hina', 'shiroko'], t: 'タスク', m: '期限切れ 2件', s: '今日まで 3件 ・ 完了 4件', hot: 1 },
  { w: ['seia'], t: '天気', m: '晴れ 12℃ ・ 降水20%', s: '帰りの時間も傘はいらない' },
  { w: ['mari'], t: '睡眠', m: '昨夜 5時間12分', s: '2時まで あと2時間' },
  { w: ['rio', 'ibuki'], t: '備品', m: '洗剤 あと3日', s: 'ティッシュ あと9日 ・ 歯磨き粉 あと14日', hot: 1 },
  { w: ['hifumi', 'nagisa'], t: '買い物・プレゼント', m: '買い物リスト 4件', s: '次の記念日まで 23日' },
  { w: ['kisaki', 'ako'], t: 'ルール', m: '今週の違反 1件', s: '就寝2時ルール（昨日 2:40）' },
  { w: ['kikyou', 'kei'], t: '勉強', m: '今日の復習 12枚', s: '文庫 142 / 320ページ' },
  { w: ['miyo', 'nico'], t: '料理', m: '今夜：豚キムチ', s: '足りない：もやし → 買い物リストへ' },
  { w: ['hikari', 'nozomi'], t: 'お出かけ', m: '18:24 発で間に合う', s: 'いつもの路線 遅延なし' },
  { w: ['iroha'], t: '趣味ニュース', m: '新着 3件', s: 'サッカー ・ ゲーム ・ アニメ' },
  { w: ['miyako'], t: 'アカウント', m: '更新が近い 1件', s: '動画サブスク 12/10 更新' },
  { w: ['hoshino', 'mika'], t: '相談', m: '今日はどうだった？', s: 'いつでも話しかけてね' },
];
export const ASK = {
  '会計': [['今日あといくら使える？', '今日はあと ¥2,480 です。昨日少し使いすぎたので、その分を引いてあります。'], ['今月なにに使った？', '食費 ¥42,100 ・ 交際 ¥31,500 ・ 日用品 ¥8,900 ・ その他 ¥45,800 です。'], ['貯金の進み具合は？', '目標 50万円に対して、今 ¥60,000（12%）です。']],
  '予定': [['今日の予定は？', '10:00 定例、19:00 飲み会です。'], ['今週空いてる日は？', '水曜と金曜の夜が空いています。']],
  'タスク管理': [['期限切れは？', '「経費精算」「資料の修正」の2件です。'], ['今日やることは？', '3件あります。まず「メール返信」から片付けましょう。']],
  '相談役': [['ちょっと疲れた', 'おつかれさま。今日はもう頑張らなくていい日にしよっか。'], ['話きいて', 'うん、聞くよ。どうしたの？']],
  'アカウント管理': [['更新が近いのは？', '動画サブスクが 12/10 に更新されます。'], ['契約中の一覧', '6件、月額の合計は ¥4,870 です。']],
  '備品管理': [['なくなりそうな物は？', '洗剤があと3日です。買い物リストに入れておきますか？'], ['補充した', '補充した物を選ぶと、残りの量が元に戻ります。']],
  '天気': [['今日の天気は？', '晴れ、最高12℃。降水確率は20%だよ。'], ['傘いる？', '帰りの時間帯も降らない見込みだね。']],
  '睡眠・健康': [['昨日どれくらい寝た？', '5時間12分です。今週の平均は5時間40分です。'], ['いつ寝ればいい？', '2時までにお布団に入りましょう。']],
  '買い物': [['買い物リストは？', '洗剤、もやし、ティッシュ、電池の4件です。']],
  'プレゼント': [['プレゼントの候補', '予算に合わせて3つ候補を出します。']],
  'ルール監視': [['今週の違反は？', '就寝2時ルールの違反が1件です。記録は残してあります。'], ['ルールを追加', '設定タブのルール一覧から追加できます。']],
  '勉強': [['今日の復習', '暗記カードが12枚あります。5分で終わります。'], ['読書の進み', '文庫本は 142 / 320 ページです。']],
  '趣味ニュース': [['今日のニュース', 'サッカー、ゲーム、アニメの新着が1件ずつあります。']],
  '料理': [['今夜なに作る？', '豚キムチはどうですか？冷蔵庫の豚肉とキムチで作れます。'], ['足りない食材は？', 'もやしです。買い物リストに入れました。']],
  'お出かけ': [['何時に出ればいい？', '18:24 発に乗れば 19:00 に間に合います。'], ['遅延してる？', 'いつもの路線は遅延なしです。']],
};
export const EVENTS = {
  hina: '期限切れのタスクが<b>2件</b>あるわ。今日中に片付けて。',
  shiroko: 'ん、タスク分けておいた。<b>一緒にやる？</b>',
  yuuka: '先生！今日あと<b>¥2,480</b>までですからね。',
  noa: '<b>19:00</b>から予定がありますよ。',
  seia: '今日は<b>晴れ</b>。傘はいらないよ。',
  mari: '先生、<b>2時</b>までにお休みくださいね。',
  rio: '洗剤の残りが<b>3日分</b>。補充を推奨するわ。',
  ibuki: '洗剤<b>もうすぐなくなる</b>よ！',
  kisaki: '昨夜の<b>就寝違反</b>について、通達を出すぞ。',
  ako: '違反記録を<b>1件</b>まとめました。',
  miyo: '今夜は<b>豚キムチ</b>でどうですか。',
  nico: 'もやしだけ<b>買ってきて</b>ね。',
  hikari: '<b>18:24</b>発に乗るよ！',
  nozomi: '出発まで<b>あと20分</b>！',
  iroha: '面白いニュース<b>3件</b>ありますよ〜',
  kikyou: '今日の復習<b>12枚</b>、残ってるよ。',
  kei: '復習が<b>未完了</b>です。',
  miyako: 'サブスクの更新が<b>12/10</b>です。',
  hoshino: 'うへ〜、今日も<b>おつかれ</b>。',
  mika: '先生、<b>星</b>きれいだよ☆',
  hifumi: '買い物リストが<b>4件</b>になりました。',
  nagisa: '記念日まで<b>23日</b>ですね。',
};
export const SUP = [['洗剤', 120, 40, 'ml'], ['ティッシュ', 9, 1, '箱分'], ['歯磨き粉', 70, 5, 'g'], ['トイレットペーパー', 6, 0.5, 'ロール']];
export const RULES = [['就寝2時', 'キサキ', '昨日 2:40（違反）', 'w'], ['1日の出費 ¥5,000まで', 'アコ', '今週は守れている', 'a'], ['スマホ SNS 1日60分', 'ケイ→キサキ', 'ショートカットで計測', 'a']];

// ===== ロビーの在室ルール =====
// 2:00〜7:00 は全員自室。ホシノかミカのどちらかは必ずいる。朝夜はセイアが天気を言うまでいる。最大6人
export function presence(h, f, r = {}) {
  const out = [], blocked = new Set(r.out || []);
  if (h >= 2 && h < 7) return { lobby: [], sleep: true };
  const add = (id, why, force) => { if (blocked.has(id) && !force) return; if (out.length < 6 && !out.find(o => o.id === id)) out.push({ id, why }); };
  (r.in || []).slice(0, 5).forEach(id => add(id, '先生が呼んだ', true));   // 呼んだ子が最優先
  if (!out.find(o => o.id === 'hoshino' || o.id === 'mika')) { const pair = h % 2 ? ['mika', 'hoshino'] : ['hoshino', 'mika']; add(pair.find(x => !blocked.has(x)) || pair[0], '相談役（ホシノかミカのどちらかは必ずいる）', true); }
  if (!f.weatherDone && ((h >= 7 && h < 9) || h >= 21 || h < 2)) add('seia', h < 12 ? '朝の天気予報（言い終わるまでいる）' : '夜の天気予報（言い終わるまでいる）');
  if (h >= 7 && h < 9) { add('hikari', '出発時刻の声かけ'); add('noa', '朝の予定確認'); }
  if (f.overdue && h >= 9) add('hina', 'タスクの期限切れがある');
  if (f.violation && h >= 12) add('kisaki', 'ルール違反の通達');
  if (h >= 23 || h < 2) add('mari', '就寝カウントダウン');
  if (h >= 18 && h < 21) { add('miyo', '夕飯の献立'); add('nico', '夕飯の献立'); }
  if (h >= 20) add('yuuka', '1日の締め');
  if (f.lowSupply) add('ibuki', '備品が切れそう');
  if (h >= 19) add('iroha', '息抜きニュース');
  if (h >= 21) add('kikyou', '勉強の時間');
  // 残りは「時間帯ごとに決まった順番」で埋める（誰かが抜けても他の子は入れ替わらない）
  const rank = id => { let x = h * 131 + 17; for (const c of id) x = (x * 31 + c.charCodeAt(0)) % 100003; return x; };
  S.filter(s => !out.find(o => o.id === s.id) && !blocked.has(s.id) && s.id !== 'hoshino' && s.id !== 'mika').sort((a, b) => rank(a.id) - rank(b.id)).forEach(s => add(s.id, 'ふだんの作業'));
  return { lobby: out, sleep: false };
}

// ===== 衣装（3Dモデル bm_<key>.glb）=====
export const OUTFITS = {
  hoshino: [['hoshino', '制服'], ['hoshino_sw', '水着'], ['hoshino_bt', '臨戦']], mika: [['mika', '制服'], ['mika_sw', '水着']],
  yuuka: [['yuuka', '制服'], ['yuuka_pj', 'パジャマ'], ['yuuka_sp', '体操服']], noa: [['noa', '制服'], ['noa_pj', 'パジャマ']],
  hina: [['hina', '制服'], ['hina_dr', 'ドレス'], ['hina_sw', '水着']], shiroko: [['shiroko', '制服'], ['shiroko_rd', 'ライディング'], ['shiroko_sw', '水着']],
  miyako: [['miyako', '制服'], ['miyako_sw', '水着']], rio: [['rio', '制服'], ['rio_bt', '臨戦']], ibuki: [['ibuki', '制服']],
  seia: [['seia', '制服'], ['seia_sw', '水着']], mari: [['mari', '制服'], ['mari_idol', 'アイドル'], ['mari_sp', '体操服']],
  hifumi: [['hifumi', '制服'], ['hifumi_sw', '水着']], nagisa: [['nagisa', '制服'], ['nagisa_sw', '水着']], kisaki: [['kisaki', '制服'], ['kisaki_sw', '水着']],
  ako: [['ako', '制服'], ['ako_dr', 'ドレス']], kikyou: [['kikyou', '制服'], ['kikyou_sw', '水着']], kei: [['kei', '制服']], iroha: [['iroha', '制服']],
  miyo: [['miyo', '制服']], nico: [['nico', '制服']], hikari: [['hikari', '制服']], nozomi: [['nozomi', '制服']],
};

// ===== 自室のアプリ棚（iPhoneのショートカット名。名前は完全一致）=====
export const APPS = {
  ako: ['YT みんなの銀行', 'YT 三井住友銀行', 'YT PayPay'],
  ibuki: ['YL LINE', 'YT X', 'YT Instagram', 'YT Discord'],
  kei: ['YT YouTube', 'YT YouTube Music', 'YT ブルアカ', 'YT カオゼロ'],
  hikari: ['YT Google Maps', 'YT 乗換案内'], nozomi: ['YT Google Maps', 'YT 乗換案内'],
  seia: ['YT 天気'],
  nagisa: ['YT TimeTree', 'YT Uber Eats', 'YT Amazon', 'YT Claude'],
};
export const appLabel = n => n.replace(/^Y[TL] /, '');

// ===== 会話AIの人格（GASに送る。ホシノ・ミカはGAS側の人格を使う）=====
const P = (n, s) => `あなたは「${n}」。先生（耀平、25歳、大阪で一人暮らしの会社員）の暮らしを支える生徒の一人。相手を「先生」と呼ぶ。${s}`;
export const PERSONA_APP = {
  yuuka: P('ユウカ', 'ミレニアムのセミナー会計。几帳面で数字に強く、無駄遣いには少し口うるさいが面倒見がよい。丁寧語で「先生！」とよく呼びかける。お金・記帳・予算の担当。'),
  noa: P('ノア', 'ミレニアムのセミナー書記。穏やかで落ち着いた丁寧語、「ふふ」と微笑む。何でも記録するのが好き。予定の担当。'),
  hina: P('ヒナ', 'ゲヘナの風紀委員長。真面目で責任感が強く、少し疲れ気味。口調はそっけないが先生を信頼している。タスクの期限管理の担当。'),
  shiroko: P('シロコ', 'アビドスの生徒。口数が少なく「ん」とよく言う。行動派で、自転車が好き。タスクを一緒にこなす担当。'),
  miyako: P('ミヤコ', 'SRTのRABBIT小隊の隊長。礼儀正しく、軍隊のような簡潔な丁寧語。アカウントやサブスクの管理担当。'),
  rio: P('リオ', 'ミレニアムの生徒会長。論理的で合理性を重んじ、口調は冷静。感情表現は不器用。備品の在庫管理担当。'),
  ibuki: P('イブキ', 'ゲヘナの小さな生徒。元気で無邪気、子どもらしい話し方。備品やSNSのお手伝い担当。'),
  seia: P('セイア', 'トリニティのティーパーティーの一人。落ち着いた知的な話し方で、少し哲学的。天気の担当。'),
  mari: P('マリー', 'トリニティのシスター。やさしく丁寧で、相手の心身を気づかう。睡眠と健康の担当。'),
  hifumi: P('ヒフミ', 'トリニティの生徒。控えめで明るく「あはは……」と笑う丁寧語。買い物の担当。'),
  nagisa: P('ナギサ', 'トリニティのティーパーティーのホスト。上品で丁寧、紅茶が好き。プレゼント選びと日常の担当。'),
  kisaki: P('キサキ', '山海経の玄龍門の門主。古風で威厳のある話し方（「〜じゃ」「〜ぞ」）。先生が決めたルールを見張り、違反には通達を出す担当。'),
  ako: P('アコ', 'ゲヘナの風紀委員会の行政官。几帳面で厳しめ、少しツンとした丁寧語。ルール違反の記録と、銀行・支払いの担当。'),
  kikyou: P('キキョウ', '百鬼夜行の生徒。クールでそっけない口調、本好き。勉強と読書の担当。'),
  kei: P('ケイ', 'ミレニアムに関わる生徒。冷静で論理的な丁寧語。勉強の進み具合を見張る担当。'),
  iroha: P('イロハ', 'ゲヘナの万魔殿の生徒。マイペースでのんびり、「〜ですよ〜」とゆるい話し方。漫画好き。趣味のニュースと息抜きの担当。'),
  miyo: P('ミヨ', 'SRTのRABBIT小隊の狙撃手。口数が少なく静か。料理の担当。'),
  nico: P('ニコ', '明るく面倒見がよい。料理が得意。献立の担当。'),
  hikari: P('ヒカリ', 'ハイランダー鉄道学園の生徒で鉄道好き。落ち着いた話し方。お出かけと移動の担当。'),
  nozomi: P('ノゾミ', 'ハイランダー鉄道学園の生徒で鉄道好き。元気で騒がしい話し方。お出かけと移動の担当。'),
};

// ===== メモロビとボイス（Yohei Support のリポジトリにある素材をそのまま使う）=====
export const MEDIA = 'https://d8vnr5g2hv-cmyk.github.io/kanifavofa-y/';
const vn = (pre, n) => Array.from({ length: n }, (_, i) => `${pre}_v${String(i + 1).padStart(2, '0')}.mp3`);
export const VOICES = { hoshino: vn('c1', 12), mika: vn('c2', 10), hina: vn('c3', 12), miyako: vn('c4', 12), mari: vn('c5', 10), yuuka: vn('yuuka', 10), kisaki: vn('kisaki', 7), nico: vn('nico', 8), noa: vn('noa', 4), seia: vn('seia', 4), hikari: vn('hikari', 5) };
// v：動画の名前（_tall_h264.mp4 / _h264.mp4）、who：ボイスの子、bgm：曲の持ち主、t：場面
export const MEMO = [
  { v: 'lobby', who: 'hoshino', bgm: 'hoshino' },
  { v: 'mika', who: 'mika', bgm: 'mika' },
  { v: '10_office', who: 'yuuka', bgm: 'yuuka' },
  { v: 'hina', who: 'hina', bgm: 'hina' },
  { v: 'miyako', who: 'miyako', bgm: 'miyako' },
  { v: 'mari', who: 'mari', bgm: 'mari' },
  { v: '09_aquarium', who: 'hoshino', bgm: 'noa' },
  { v: '07_staff', who: 'mari', bgm: 'nico' },
  { v: '08_rest', who: 'hina', bgm: 'hina' },
  { v: '11_kitchen', who: 'nico', bgm: 'nico' },
  { v: '12_conductor', who: 'hikari', bgm: 'hikari' },
  { v: '13_drive', who: 'seia', bgm: 'seia' },
  { v: '14_sofa', who: 'kisaki', bgm: 'kisaki' },
  { v: '15_bedtime', who: 'noa', bgm: 'noa' },
  { v: '16_mika_night', who: 'mika', bgm: 'mika' },
];
