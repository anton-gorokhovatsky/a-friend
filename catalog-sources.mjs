const digestArchive = 'Оглавление в архиве AD. Для полного выпуска нужна подписка.';
const italianDigest = {
  title: 'Architectural Digest Italia, June 2026',
  href: 'https://condenast.overdrive.com/media/13288252',
  summary: 'Открытый фрагмент в OverDrive. Для полного выпуска нужен доступ через библиотеку.'
};

// Verified public reading and video sources for the subscription catalog.
const sources = {
  library: new Map([
    ['Architectural Digest USA, November 2026', {
      href: 'https://archive.architecturaldigest.com/issue/20261101',
      summary: digestArchive
    }],
    ['AD Architectural Digest USA, October 2026', {
      title: 'Architectural Digest USA, October 2026',
      href: 'https://archive.architecturaldigest.com/issue/20261001',
      summary: digestArchive
    }],
    ['Elle Decor India, August–September 2026', {
      href: 'https://elledecor.in/magazine/august-september-2026/',
      summary: 'Обложка и условия подписки на сайте ELLE DECOR India.'
    }],
    ['AD Architectural Digest Italia, June 2026', italianDigest],
    ['AD Architectural Digest Italia Giugno 2026', {
      ...italianDigest,
      duplicateOf: 'AD Architectural Digest Italia, June 2026'
    }]
  ]),
  school: new Map([
    ['Архитектура', {
      id: 'architecture',
      summary: 'Пять лекций A–House о Венецианской биеннале и репортаж о встрече A–School в ММОМА.',
      readingLinks: [
        {
          href: 'https://ahouseproject.com/tpost/inznvtelv1-tsikl-lektsii-posvyaschennih-venetsii',
          label: 'Смотреть лекции о Венецианской биеннале (2024)'
        },
        {
          href: 'https://news.ahouseproject.com/a-school-2026-novye-podhody-k-proektirovaniyu/',
          label: 'Читать о встрече «Городские явления» (2026)'
        }
      ]
    }],
    ['a-fest-2026', {
      summary: 'Записи презентации выставки «Архитектура 2.0» и лекции об инфраструктуре связи.',
      readingLinks: [
        {
          href: 'https://www.youtube.com/watch?v=yiTnB3unIHA',
          label: 'Смотреть лекцию «Где проходит сигнал»'
        }
      ]
    }]
  ]),
  press: new Map([
    ['A–Sport (04)', {
      id: 'a-sport-04',
      summary: 'Два материала из печатного номера доступны на сайте A–News.',
      readingLinks: [
        {
          href: 'https://news.ahouseproject.com/a-interview-aleksej-molchanov/',
          label: 'A–Interview: Алексей Молчанов'
        },
        {
          href: 'https://news.ahouseproject.com/a-plan-anna-polyakova-artemeva/',
          label: 'A–Plan: Анна Полякова-Артемьева'
        }
      ]
    }],
    ['A–News (08)', {
      id: 'a-news-08',
      summary: 'Выпуск о бумаге, подготовленный вместе с Cosmoscow.',
      readingLinks: [
        {
          href: 'https://news.ahouseproject.com/a-interview-igor-samolet/',
          label: 'Читать интервью с Игорем Самолетом'
        },
        {
          href: 'https://t.me/ahouseproject/9237',
          label: 'Фрагмент вишлиста в Telegram'
        },
        {
          href: 'https://t.me/ahouseproject/9040',
          label: 'Анонс выпуска в Telegram'
        }
      ]
    }]
  ])
};

export function withCatalogSources(sections) {
  return sections.map(section => {
    if (!Object.hasOwn(sources, section.id)) return section;
    const sectionSources = sources[section.id];
    const items = section.items.flatMap(item => {
      const source = sectionSources.get(item.id || item.title);
      if (!source || item.href) return [item];

      const { duplicateOf, readingLinks, ...reading } = source;
      if (duplicateOf && section.items.some(other => other.title === duplicateOf &&
        JSON.stringify(other.groups) === JSON.stringify(item.groups))) return [];

      const supplemented = { ...item, ...reading };
      if (readingLinks) {
        const existing = item.readingLinks || [];
        const existingUrls = new Set([item.source, ...existing.map(link => link.href)]);
        supplemented.readingLinks = [...existing, ...readingLinks.filter(link => !existingUrls.has(link.href))];
      }
      return [supplemented];
    });
    return { ...section, items };
  });
}
