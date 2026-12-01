/** IATAコード → 空港名（入力補助用。一覧にないコードも入力可能） */
export const AIRPORTS: Record<string, string> = {
  FUK: '福岡', HND: '羽田', NRT: '成田', ITM: '伊丹', KIX: '関西', UKB: '神戸', NGO: '中部', OKA: '那覇', CTS: '新千歳',
  OKD: '丘珠', HKD: '函館', AKJ: '旭川', MMB: '女満別', KUH: '釧路', OBO: '帯広', WKJ: '稚内', SHB: '中標津', MBE: '紋別', OIR: '奥尻', RIS: '利尻',
  AOJ: '青森', MSJ: '三沢', HNA: '花巻', SDJ: '仙台', AXT: '秋田', ONJ: '大館能代', GAJ: '山形', SYO: '庄内', FKS: '福島',
  IBR: '茨城', HAC: '八丈島', OIM: '大島', MYE: '三宅島', NKM: '県営名古屋', FSZ: '静岡', MMJ: '松本', KIJ: '新潟', TOY: '富山', KMQ: '小松', NTQ: '能登',
  SHM: '南紀白浜', TJH: '但馬', OKJ: '岡山', HIJ: '広島', UBJ: '山口宇部', IWK: '岩国', TTJ: '鳥取', YGJ: '米子', IZO: '出雲', IWJ: '萩・石見', OKI: '隠岐',
  TAK: '高松', TKS: '徳島', MYJ: '松山', KCZ: '高知', KKJ: '北九州', HSG: '佐賀', NGS: '長崎', KMJ: '熊本', OIT: '大分', KMI: '宮崎', KOJ: '鹿児島',
  TSJ: '対馬', IKI: '壱岐', FUJ: '五島福江', AXJ: '天草', TNE: '種子島', KUM: '屋久島', ASJ: '奄美', KKX: '喜界', TKN: '徳之島', OKE: '沖永良部', RNJ: '与論',
  ISG: '石垣', MMY: '宮古', SHI: '下地島', UEO: '久米島', KTD: '北大東', MMD: '南大東', OGN: '与那国', TRA: '多良間',
  ICN: 'ソウル仁川', GMP: 'ソウル金浦', PUS: '釜山', TPE: '台北桃園', TSA: '台北松山', KHH: '高雄', HKG: '香港', PVG: '上海浦東', SHA: '上海虹橋', PEK: '北京',
  BKK: 'バンコク', SIN: 'シンガポール', KUL: 'クアラルンプール', MNL: 'マニラ', SGN: 'ホーチミン', HAN: 'ハノイ', CGK: 'ジャカルタ', DEL: 'デリー',
  SYD: 'シドニー', MEL: 'メルボルン', HNL: 'ホノルル', GUM: 'グアム', LAX: 'ロサンゼルス', SFO: 'サンフランシスコ', SEA: 'シアトル', JFK: 'ニューヨーク',
  ORD: 'シカゴ', BOS: 'ボストン', DFW: 'ダラス', YVR: 'バンクーバー', LHR: 'ロンドン', CDG: 'パリ', FRA: 'フランクフルト', HEL: 'ヘルシンキ', MAD: 'マドリード', DOH: 'ドーハ',
};

export const airportName = (code: string) => AIRPORTS[code] ?? code;

/** 最近使った区間が無いときに出す初期チップ（ホーム空港 福岡） */
export const DEFAULT_ROUTES = ['FUK-HND', 'HND-FUK', 'FUK-ITM', 'FUK-OKA', 'HND-OKA', 'FUK-CTS'];
