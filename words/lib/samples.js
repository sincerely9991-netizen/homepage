// 第一次打開時放進去的三個示例，不填金鑰也能試。三篇短文都是現寫的練習文，不是引文。
// 每個單字：[句子裡的樣子, 原形, 讀音, 級別, 詞性, 意思]

export const samples = () => {
  const now = Date.now();
  return [
    {
      id: 'demo-en', type: 'text', title: 'Why old temples move（示例短文）', lang: 'en', created: now, demo: true,
      parts: [
        {
          st: 'ok',
          s: [
            {
              x: 'Old wooden temples look still, but they are always moving a little.', zh: '老木造寺廟看起來靜止不動，其實一直在微微移動。',
              w: [['temples', 'temple', 'ˈtempəl', 'B1', '名', '寺廟'], ['still', 'still', 'stɪl', 'B1', '形', '靜止的']],
            },
            {
              x: 'When an earthquake hits, the joints rub against each other and absorb the energy.', zh: '地震來的時候，接合的地方互相摩擦，把能量吸收掉。',
              w: [['joints', 'joint', 'dʒɔɪnt', 'B2', '名', '接合處'], ['rub against', 'rub against', 'rʌb əˈɡenst', 'B2', '片語', '和……摩擦'], ['absorb', 'absorb', 'əbˈzɔːrb', 'B2', '動', '吸收（能量）']],
            },
            {
              x: 'During repairs, carpenters replace only the damaged parts and keep the rest.', zh: '修理時，木匠只換掉壞的部分，其餘的都留下。',
              w: [['carpenters', 'carpenter', 'ˈkɑːrpəntər', 'B2', '名', '木匠'], ['replace', 'replace', 'rɪˈpleɪs', 'B1', '動', '換掉'], ['the rest', 'the rest', 'ðə rest', 'B1', '片語', '其餘的']],
            },
          ],
        },
      ],
    },
    {
      id: 'demo-ja', type: 'text', title: '貫のはたらき（示例短文）', lang: 'ja', created: now - 1, demo: true,
      parts: [
        {
          st: 'ok',
          s: [
            {
              x: '貫は、柱を貫いて通す水平の材である。', zh: '貫，是穿過柱子、水平放置的構件。',
              w: [['貫', '貫', 'ぬき', '專業', '名', '貫（穿柱的橫木）'], ['貫いて', '貫く', 'つらぬく', 'N1', '動', '穿過、貫穿'], ['水平', '水平', 'すいへい', 'N2', '名', '水平']],
            },
            {
              x: '地震で柱が傾くと、貫と柱が接するところがめり込み、揺れの力を吸収する。', zh: '地震時柱子一傾斜，貫和柱接觸的地方會被壓得陷進去，吸收搖晃的力。',
              w: [
                ['傾く', '傾く', 'かたむく', 'N2', '動', '傾斜'], ['接する', '接する', 'せっする', 'N2', '動', '接觸'], ['めり込み', 'めり込む', 'めりこむ', '專業', '動', '陷進去、壓入'],
                ['揺れ', '揺れ', 'ゆれ', 'N2', '名', '搖晃'], ['吸収する', '吸収する', 'きゅうしゅうする', 'N2', '動', '吸收'],
              ],
            },
            {
              x: '修理では、傷んだ部分だけを取り替え、使える材はできるだけ残す。', zh: '修理時只換掉壞了的部分，還能用的木料盡量保留。',
              w: [['傷んだ', '傷む', 'いたむ', 'N2', '動', '損壞'], ['取り替え', '取り替える', 'とりかえる', 'N3', '動', '更換']],
            },
          ],
        },
      ],
    },
    {
      id: 'demo-ko', type: 'text', title: '단어 외우기（示例短文）', lang: 'ko', created: now - 2, demo: true,
      parts: [
        {
          st: 'ok',
          s: [
            { x: '요즘 저는 매일 아침 지하철에서 단어를 외워요.', zh: '最近我每天早上在捷運上背單字。', w: [['요즘', '요즘', 'yojeum', '2級', '名', '最近'], ['외워요', '외우다', 'oeuda', '2級', '動', '背、記住']] },
            {
              x: '처음에는 금방 잊어버렸지만, 여러 번 들으니까 점점 익숙해졌어요.', zh: '一開始很快就忘了，但聽了很多遍以後，慢慢就熟了。',
              w: [
                ['금방', '금방', 'geumbang', '3級', '副', '很快、馬上'], ['잊어버렸지만', '잊어버리다', 'ijeobeorida', '3級', '動', '忘掉'],
                ['점점', '점점', 'jeomjeom', '3級', '副', '漸漸'], ['익숙해졌어요', '익숙해지다', 'iksukhaejida', '4級', '動', '變熟悉'],
              ],
            },
          ],
        },
      ],
    },
  ];
};
