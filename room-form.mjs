export const roomPath = '/account/room/';
export const roomRequestIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const moscowDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });

export function roomDateMinimum() {
  return moscowDay.format(new Date());
}

export function checkRoomRequest(form) {
  const fields = {
    id: (form.get('id') || '').slice(0, 36),
    date: (form.get('date') || '').slice(0, 10),
    start: (form.get('start') || '').slice(0, 5),
    end: (form.get('end') || '').slice(0, 5),
    guests: (form.get('guests') || '').slice(0, 8),
    format: (form.get('format') || '').trim().slice(0, 400)
  };
  const errors = {};
  const date = new Date(fields.date + 'T12:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) || !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== fields.date || fields.date < roomDateMinimum()) {
    errors.date = 'Выберите сегодняшнюю или будущую дату.';
  }
  if (!timePattern.test(fields.start)) errors.start = 'Укажите время начала.';
  if (!timePattern.test(fields.end) || (timePattern.test(fields.start) && fields.end <= fields.start)) {
    errors.end = 'Укажите время окончания позже начала.';
  }
  if (!/^[1-9][0-9]*$/.test(fields.guests)) errors.guests = 'Укажите целое число гостей.';
  if (!fields.format) errors.format = 'Укажите формат встречи.';
  if (!roomRequestIdPattern.test(fields.id)) fields.id = crypto.randomUUID();
  return { fields, errors };
}
