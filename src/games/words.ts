import type { Lang } from '../shared/lang.ts';

/** Secret words for Fake Artist, by category. A category needs at least six words, because the faker picks from six. */
export const WORDS: Record<Lang, Record<string, string[]>> = {
  en: {
    Animals: ['elephant', 'snail', 'giraffe', 'octopus', 'penguin', 'crocodile', 'spider', 'rabbit', 'shark', 'bat', 'camel', 'owl'],
    Food: ['pizza', 'ice cream', 'banana', 'sushi', 'croissant', 'burger', 'pineapple', 'fried egg', 'cheese', 'birthday cake', 'carrot', 'popcorn'],
    'In the house': ['toilet', 'lamp', 'bathtub', 'fridge', 'armchair', 'stairs', 'washing machine', 'bed', 'mirror', 'toothbrush', 'key', 'clock'],
    Vehicles: ['bicycle', 'helicopter', 'submarine', 'tractor', 'sailing boat', 'rocket', 'bus', 'hot air balloon', 'skateboard', 'train', 'ambulance', 'tank'],
    Jobs: ['firefighter', 'chef', 'astronaut', 'clown', 'dentist', 'pirate', 'farmer', 'hairdresser', 'magician', 'police officer', 'painter', 'king'],
    Places: ['beach', 'castle', 'desert', 'volcano', 'airport', 'supermarket', 'graveyard', 'island', 'igloo', 'zoo', 'lighthouse', 'playground'],
    'Things to wear': ['sunglasses', 'top hat', 'high heels', 'scarf', 'swimsuit', 'tie', 'backpack', 'crown', 'boots', 'wedding dress', 'glove', 'helmet'],
    'Sports and games': ['football', 'basketball', 'skiing', 'boxing', 'golf', 'surfing', 'chess', 'tennis', 'bowling', 'archery', 'fishing', 'darts'],
    'Made-up creatures': ['dragon', 'mermaid', 'ghost', 'unicorn', 'vampire', 'robot', 'zombie', 'alien', 'witch', 'yeti', 'cyclops', 'genie'],
    Objects: ['guitar', 'drum', 'hammer', 'piano', 'scissors', 'trumpet', 'saw', 'violin', 'microphone', 'ladder', 'umbrella', 'magnet'],
  },
  ja: {
    動物: ['ゾウ', 'カタツムリ', 'キリン', 'タコ', 'ペンギン', 'ワニ', 'クモ', 'ウサギ', 'サメ', 'コウモリ', 'ラクダ', 'フクロウ'],
    食べ物: ['ピザ', 'ソフトクリーム', 'バナナ', '寿司', 'おにぎり', 'ハンバーガー', 'パイナップル', '目玉焼き', 'ラーメン', '誕生日ケーキ', 'ニンジン', 'スイカ'],
    家の中の物: ['トイレ', '電気スタンド', 'お風呂', '冷蔵庫', 'こたつ', '階段', '洗濯機', 'ベッド', '鏡', '歯ブラシ', '鍵', '時計'],
    乗り物: ['自転車', 'ヘリコプター', '潜水艦', 'トラクター', 'ヨット', 'ロケット', 'バス', '気球', 'スケートボード', '新幹線', '救急車', '戦車'],
    仕事: ['消防士', '料理人', '宇宙飛行士', 'ピエロ', '歯医者', '海賊', '農家', '美容師', 'マジシャン', '警察官', '画家', '王様'],
    場所: ['砂浜', 'お城', '砂漠', '火山', '空港', 'スーパー', 'お墓', '無人島', '神社', '動物園', '灯台', '公園'],
    身に着ける物: ['サングラス', 'シルクハット', 'ハイヒール', 'マフラー', '水着', 'ネクタイ', 'リュック', '王冠', '長靴', '着物', '手袋', 'ヘルメット'],
    スポーツと遊び: ['サッカー', 'バスケットボール', 'スキー', 'ボクシング', 'ゴルフ', 'サーフィン', '将棋', 'テニス', 'ボウリング', '相撲', '釣り', 'ダーツ'],
    空想の生き物: ['ドラゴン', '人魚', 'おばけ', 'ユニコーン', '吸血鬼', 'ロボット', 'ゾンビ', '宇宙人', '魔女', '雪男', '河童', '鬼'],
    いろいろな物: ['ギター', '太鼓', '金づち', 'ピアノ', 'はさみ', 'トランペット', 'のこぎり', 'バイオリン', 'マイク', 'はしご', '傘', '磁石'],
  },
};
