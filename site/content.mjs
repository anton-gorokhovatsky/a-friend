const house = 'https://anton-gorokhovatsky.github.io/a-house/';
const news = 'https://news.ahouseproject.com/';

export const sections = [
  {
    path: 'news/', label: 'A–News', title: 'A–News', items: [
      {
        id: 'design-museum-gent',
        title: 'Музей дизайна в Генте возобновил работу после реконструкции',
        summary: 'Новое крыло связало исторические корпуса музея вокруг внутреннего двора.',
        paragraphs: [
          'Новый корпус спроектировали бюро Carmody Groarke и студия ATAMA. За реставрацию исторической части отвечало бельгийское бюро RE-ST.',
          'В облицовке использован кирпич Gent Waste Brick. Его делают из местных строительных отходов, в том числе дроблёного бетона и стекла.'
        ],
        photo: {
          file: 'design-museum-gent.jpg', width: 1400, height: 1139, alt: 'Новое крыло Музея дизайна над исторической застройкой Гента',
          credit: 'Фото Михила де Клене для Design Museum Gent'
        },
        source: news + 'muzej-dizajna-v-gente-vozobnovil-rabotu-posle-rekonstrukczii/',
        sourceLabel: 'Читать статью в A–News'
      },
      {
        id: 'sculpt',
        title: 'Sculpt: пространство, обращённое внутрь',
        summary: 'Авторы интерьера рассказывают, как сложная планировка задала устройство двухэтажной студии.',
        paragraphs: [
          'Мария Качалова, Никита Дьяконов и Ксения Кравцова организовали интерьер вокруг объёма с пробковой отделкой. Он разделяет вход и зоны ожидания.',
          'Свет проходит вглубь студии через полупрозрачные перегородки. Бетонный потолок и стальная лестница соседствуют с деревом и мрамором.'
        ],
        photo: { file: 'sculpt.jpg', width: 1400, height: 1050, alt: 'Интерьер студии Sculpt', credit: 'Фото из публикации A–News' },
        source: news + 'sculpt-prostranstvo-obrashhennoe-vnutr/',
        sourceLabel: 'Читать интервью в A–News'
      }
    ]
  },
  {
    path: 'guides/', label: 'Гиды', title: 'Путеводители', items: [
      {
        id: 'saint-petersburg',
        title: 'Петербург с Алексеем Городневым',
        summary: 'Музей «Полторы комнаты», Большой зал филармонии и город с высоты Исаакиевского собора.',
        paragraphs: [
          'Основатель Pianissimo Алексей Городнев предлагает начать со знакомства с музейным и музыкальным Петербургом. В маршруте есть как городские институции, так и любимые места автора.'
        ],
        source: news + 'a-guide/',
        sourceLabel: 'Открыть путеводитель в A–News'
      },
      {
        id: 'tokyo',
        title: 'Токио',
        summary: 'Редакция A–News собрала маршрут по городу через архитектуру, искусство и предметный дизайн.',
        paragraphs: [
          'В числе остановок — музей Хокусая в районе Сумида и шоурум Ozeki & Co, где можно увидеть бумажные светильники Исаму Ногути.'
        ],
        source: news + 'a-guide-tokio/',
        sourceLabel: 'Открыть путеводитель в A–News'
      },
      {
        id: 'suzdal',
        title: 'Суздаль с детьми',
        summary: 'Прогулка по торговым рядам, старому городу и современным культурным площадкам.',
        paragraphs: [
          'Редакция A–Kids предлагает поискать окаменелости в камне торговых рядов и рассмотреть отражения города в стеклянном павильоне «Аквариум».'
        ],
        source: news + 'a-guide-chto-delat-v-suzdale-etim-letom/',
        sourceLabel: 'Открыть путеводитель в A–News'
      }
    ]
  },
  {
    path: 'calendar/', label: 'Афиша', title: 'Афиша', items: [
      {
        id: 'archaeology-of-the-future',
        title: 'Археология будущего',
        meta: '9 декабря 2026 · 19:30 МСК',
        source: house + 'calendar/archaeology-of-the-future/',
        sourceLabel: 'Условия участия на сайте A–House'
      }
    ],
    source: house + 'calendar/',
    sourceLabel: 'Календарь событий A–House'
  }
];

export const about = {
  path: 'about/',
  label: 'О подписке',
  title: 'Подписка A–Friend',
  summary: 'Журналы, газеты и путеводители A–House об архитектуре, дизайне и городе.',
  paragraphs: [
    'В приложении A–House доступны полные выпуски изданий, тематические подборки и путеводители. Открытые статьи и примеры маршрутов собраны в разделе A–News и в гидах.'
  ],
  links: [
    { href: house + 'a-friend/', label: 'Подробнее о подписке' },
    { href: house + 'press/', label: 'Издательство и архив выпусков A–House' }
  ]
};
