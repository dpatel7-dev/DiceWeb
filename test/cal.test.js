// The calendar's know-how (js/callogic.js): iCal files in, repeating events, plain words, iCal out.
process.env.TZ = 'America/New_York';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/callogic.js');

const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', 'X-WR-CALNAME:School',
  'BEGIN:VTIMEZONE', 'TZID:America/Los_Angeles', 'BEGIN:STANDARD', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0800', 'DTSTART:19701101T020000', 'END:STANDARD', 'END:VTIMEZONE',
  // a weekly class, Mon and Wed, with one week skipped and one moved
  'BEGIN:VEVENT', 'UID:class-1@google.com', 'DTSTART;TZID=America/New_York:20261102T090000', 'DTEND;TZID=America/New_York:20261102T095000',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261218T235959Z', 'EXDATE;TZID=America/New_York:20261125T090000', 'SUMMARY:Biology\\, Period 1',
  'LOCATION:Room 2', 'DESCRIPTION:Bring the\\nlab book', 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:class-1@google.com', 'RECURRENCE-ID;TZID=America/New_York:20261130T090000', 'DTSTART;TZID=America/New_York:20261130T130000',
  'DTEND;TZID=America/New_York:20261130T135000', 'SUMMARY:Biology (moved)', 'END:VEVENT',
  // all day, two days
  'BEGIN:VEVENT', 'UID:break@google.com', 'DTSTART;VALUE=DATE:20261126', 'DTEND;VALUE=DATE:20261128', 'SUMMARY:Thanksgiving break', 'END:VEVENT',
  // in another time zone: 9am in Los Angeles is noon in New York
  'BEGIN:VEVENT', 'UID:call@x', 'DTSTART;TZID="America/Los_Angeles":20261203T090000', 'DURATION:PT30M', 'SUMMARY:Call with the west coast', 'END:VEVENT',
  // in UTC, and a long folded line
  'BEGIN:VEVENT', 'UID:utc@x', 'DTSTART:20261204T150000Z', 'DTEND:20261204T160000Z', 'SUMMARY:A very long title that goes on and on so that the line has to be fo',
  ' lded onto the next one', 'END:VEVENT',
  // cancelled: left out
  'BEGIN:VEVENT', 'UID:gone@x', 'DTSTART:20261205T150000Z', 'STATUS:CANCELLED', 'SUMMARY:Cancelled', 'END:VEVENT',
  // an Outlook time zone name, and the third Thursday of every month
  'BEGIN:VEVENT', 'UID:club@x', 'DTSTART;TZID=Eastern Standard Time:20261119T190000', 'DTEND;TZID=Eastern Standard Time:20261119T200000', 'RRULE:FREQ=MONTHLY;BYDAY=3TH;COUNT=4', 'SUMMARY:Club', 'END:VEVENT',
  'END:VCALENDAR', ''].join('\r\n');

test('cal: an .ics file comes in whole', () => {
  const { name, events } = C.parse(ICS);
  assert.strictEqual(name, 'School');
  assert.strictEqual(events.length, 6);
  const bio = events.find((e) => e.title === 'Biology, Period 1');
  assert.strictEqual(bio.start, '2026-11-02T09:00');
  assert.strictEqual(bio.end, '2026-11-02T09:50');
  assert.strictEqual(bio.where, 'Room 2');
  assert.strictEqual(bio.notes, 'Bring the\nlab book');
  assert.strictEqual(bio.remind, 10);
  assert.deepStrictEqual(bio.rule.days.sort(), [1, 3]);
  assert.ok(bio.skip.includes('2026-11-25T09:00') && bio.skip.includes('2026-11-30T09:00'), JSON.stringify(bio.skip));
  const brk = events.find((e) => e.title === 'Thanksgiving break');
  assert.deepStrictEqual([brk.allDay, brk.start, brk.end], [true, '2026-11-26', '2026-11-28']);
  assert.strictEqual(events.find((e) => e.uid === 'call@x').start, '2026-12-03T12:00');
  assert.strictEqual(events.find((e) => e.uid === 'call@x').end, '2026-12-03T12:30');
  assert.strictEqual(events.find((e) => e.uid === 'utc@x').start, '2026-12-04T10:00');
  assert.match(events.find((e) => e.uid === 'utc@x').title, /folded onto the next one$/);
  assert.ok(!events.some((e) => e.title === 'Cancelled'));
  assert.strictEqual(events.find((e) => e.uid === 'club@x').start, '2026-11-19T19:00');
});

test('cal: repeating events happen when they should', () => {
  const { events } = C.parse(ICS);
  const bio = events.find((e) => e.title === 'Biology, Period 1');
  const nov = C.occurrences(bio, '2026-11-23', '2026-12-06').map((o) => o.key);
  // the 23rd; the 25th was skipped; the 30th moved; then Dec 2
  assert.deepStrictEqual(nov, ['2026-11-23', '2026-12-02']);
  const all = C.occurrences(bio, '2026-11-01', '2027-01-31');
  assert.strictEqual(all[all.length - 1].key, '2026-12-16', 'stops at UNTIL');
  const club = events.find((e) => e.uid === 'club@x');
  assert.deepStrictEqual(C.occurrences(club, '2026-11-01', '2027-06-30').map((o) => o.key), ['2026-11-19', '2026-12-17', '2027-01-21', '2027-02-18']);
  // a long way from the start, without stepping through every day
  const daily = { start: '2020-01-01T08:00', end: '2020-01-01T08:30', rule: { freq: 'daily', every: 3 } };
  const far = C.occurrences(daily, '2026-11-28', '2026-12-03');
  assert.ok(far.length >= 1 && far.length <= 3, far.length);
  far.forEach((o) => assert.strictEqual(((o.start - new Date(2020, 0, 1, 8)) / 864e5) % 3 < 0.05 || ((o.start - new Date(2020, 0, 1, 8)) / 864e5) % 3 > 2.95, true));
  // every year, a birthday
  const bday = { start: '2010-03-03', end: '2010-03-04', allDay: true, rule: { freq: 'yearly', every: 1 } };
  assert.deepStrictEqual(C.occurrences(bday, '2026-01-01', '2027-12-31').map((o) => o.key), ['2026-03-03', '2027-03-03']);
  // the last Friday of the month
  const lastFri = { start: '2026-01-30T17:00', end: '2026-01-30T18:00', rule: { freq: 'monthly', every: 1, nth: [[-1, 5]] } };
  assert.deepStrictEqual(C.occurrences(lastFri, '2026-11-01', '2026-12-31').map((o) => o.key), ['2026-11-27', '2026-12-25']);
  // an all-day event over two days shows on both
  const brk = events.find((e) => e.title === 'Thanksgiving break');
  assert.strictEqual(C.occurrences(brk, '2026-11-27', '2026-11-27').length, 1);
  assert.strictEqual(C.occurrences(brk, '2026-11-28', '2026-11-28').length, 0);
});

test('cal: plain words become events', () => {
  const now = new Date(2026, 10, 28, 17, 30); // a Saturday
  const q = (s) => C.quick(s, now);
  assert.deepStrictEqual(q('Dentist Friday 3pm for an hour'), { title: 'Dentist', where: '', allDay: false, start: '2026-12-04T15:00', end: '2026-12-04T16:00' });
  assert.deepStrictEqual(q('Soccer every Tuesday at 5pm').rule, { freq: 'weekly', every: 1, days: [2] });
  assert.deepStrictEqual([q('Trip Dec 20 to Dec 27').start, q('Trip Dec 20 to Dec 27').end, q('Trip Dec 20 to Dec 27').allDay], ['2026-12-20', '2026-12-28', true]);
  assert.strictEqual(q('Party Saturday 7-10pm').end, '2026-11-28T22:00');
  assert.strictEqual(q('Meeting at 2:30 pm on Monday at the library').where, 'the library');
  assert.deepStrictEqual(q('Book club every other week on thursday at 7').rule, { freq: 'weekly', every: 2, days: [4] });
  assert.strictEqual(q('Lunch with Sam tomorrow at noon').start, '2026-11-29T12:00');
  assert.strictEqual(q('Call grandma'), null);
});

test('cal: events go back out as an .ics file other calendars read', () => {
  const mine = [
    { id: 'a1', title: 'Soccer, with Sam; bring water', start: '2026-12-01T17:00', end: '2026-12-01T18:00', allDay: false, where: 'Park', rule: { freq: 'weekly', every: 1, days: [2] }, skip: ['2026-12-08T17:00'], remind: 15 },
    { id: 'a2', title: 'Trip', start: '2026-12-20', end: '2026-12-28', allDay: true },
  ];
  const text = C.ics(mine, 'Mine');
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.ok(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  const back = C.parse(text).events;
  assert.strictEqual(back.length, 2);
  assert.strictEqual(back[0].title, 'Soccer, with Sam; bring water');
  assert.deepStrictEqual(back[0].rule, { freq: 'weekly', every: 1, days: [2] });
  assert.deepStrictEqual(back[0].skip, ['2026-12-08T17:00']);
  assert.strictEqual(back[0].remind, 15);
  assert.deepStrictEqual([back[1].start, back[1].end, back[1].allDay], ['2026-12-20', '2026-12-28', true]);
  assert.strictEqual(C.webcal('webcal://calendar.google.com/calendar/ical/x/basic.ics'), 'https://calendar.google.com/calendar/ical/x/basic.ics');
  assert.strictEqual(C.webcal('javascript:alert(1)'), null);
});
