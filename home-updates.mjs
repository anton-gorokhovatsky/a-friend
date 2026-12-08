import { entriesFor } from './catalog.mjs';

const dayMs = 24 * 60 * 60 * 1000;
const moscowOffset = 3 * 60 * 60 * 1000;
const recentWindow = 14 * dayMs;
export const homeVisitGap = 30 * 60 * 1000;
export const homeViewPath = '/account/home-view/';
export const homeViewHeader = 'X-A-Friend-Home-At';

const kinds = {
  guides: 'Гид',
  press: 'Издание',
  calendar: 'Афиша',
  benefits: 'Привилегия'
};

function moscowDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time - moscowOffset;
}

function addedTime(value) {
  const day = moscowDay(value);
  if (day !== null) return day;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      moscowDay(value.slice(0, 10)) === null) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function offerDeadline(item) {
  if (item.validUntil !== undefined) return moscowDay(item.validUntil);
  // Existing offers give their end date in a separate conditions paragraph.
  for (const paragraph of item.paragraphs || []) {
    const date = /предложение\s+действительно\s+до\s+(\d{2})\.(\d{2})\.(\d{4})/iu.exec(paragraph);
    if (date) return moscowDay(date[3] + '-' + date[2] + '-' + date[1]);
  }
  return null;
}

export function canShowHomeEntry(section, item, now) {
  if (item.archived) return false;
  if (section.id === 'calendar') {
    const day = moscowDay(item.date);
    if (day === null) return false;
    if (item.startsAt !== undefined) {
      const starts = addedTime(item.startsAt);
      return starts !== null && starts >= day && starts < day + dayMs && starts > now;
    }
    const clock = /^([01]\d|2[0-3]):([0-5]\d)(?=\s|[–—-]|$)/u.exec(item.meta || '');
    const minutes = clock ? Number(clock[1]) * 60 + Number(clock[2]) : 0;
    return day + minutes * 60 * 1000 > now;
  }
  if (section.id === 'benefits') {
    const day = offerDeadline(item);
    return day === null ? item.validUntil === undefined : day + dayMs > now;
  }
  return true;
}

export function homeCatalogEntries({ librarySections }, profile) {
  return librarySections.flatMap(section => {
    if (!Object.hasOwn(kinds, section.id)) return [];
    const items = profile ? entriesFor(section, profile) : section.items;
    return items
      .filter(item => (item.href ? /^(?:https:\/\/|\/account\/)/.test(item.href) : item.id) &&
        (section.id !== 'press' || item.documents?.length))
      .map(item => ({ section, item, key: section.id + '/' + (item.id || item.href), addedAt: addedTime(item.addedAt) }));
  });
}

export function homeUpdates(library, profile, { arrivals = new Map(), previous = null, now = Date.now() } = {}) {
  const cutoff = previous ?? now - recentWindow;
  const items = homeCatalogEntries(library, profile).flatMap(({ section, item, key, addedAt }) => {
    const availableAt = addedAt ?? arrivals.get(key);
    if (availableAt == null || availableAt <= cutoff || availableAt > now || !canShowHomeEntry(section, item, now)) return [];
    if (section.id === 'press' && !item.documents.some(file =>
      file.asset ? library.participantMediaAllowed(file.asset, profile) : file.path)) return [];
    return [{ section, item, label: kinds[section.id], key, availableAt }];
  });
  items.sort((left, right) => right.availableAt - left.availableAt || left.key.localeCompare(right.key));
  return previous === null ? items.slice(0, 4) : items;
}

export function previousHomeView(visit, now) {
  if (!visit) return null;
  return now - visit.viewedAt >= homeVisitGap ? visit.viewedAt : visit.previous;
}
