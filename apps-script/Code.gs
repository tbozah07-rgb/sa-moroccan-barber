/**
 * SA Moroccan Barber – booking tickets
 *
 * Paste this into Extensions > Apps Script of a Google Sheet, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * The website sends each booking here. This script:
 *   1. checks the booking against the real prices and trading hours,
 *   2. gives it a ticket number (SMB-yymmdd-0001, counting up),
 *   3. adds it to the "Tickets" sheet,
 *   4. emails the ticket to the client, with a hidden copy to you.
 */

const SHOP = 'SA Moroccan Barber';
const BARBER = 'Tbozah';
const BARBER_PHONE = '072 488 2145';
const BARBER_WHATSAPP = '27724882145';
const ADDRESS = 'Close to Ilanga Mall, Mbombela (Nelspruit), 1200';
const TZ = 'Africa/Johannesburg';
const SEND_ME_A_COPY = true; // hidden copy of every ticket to the account that runs this script

const SERVICES = {
  cut: ['Men’s haircut', 130],
  fade: ['Men’s fade', 180],
  cutshave: ['Haircut and shave', 250],
  fadeshave: ['Fade and shave', 300],
  student: ['Student / high school cut', 120],
  studentfade: ['Student / high school fade', 150],
  kids: ['Kids’ cut', 100],
  kidsfade: ['Kids’ fade', 150],
  pension: ['Pensioners', 120],
  wax: ['Waxing', 160],
  relax: ['Relaxer', 200],
  dye: ['Dye', 200]
};

// 0 Sunday … 6 Saturday: open ranges in hours (Friday closed 12:30–13:30)
const HOURS = [[[8, 14]], [[8, 18]], [[8, 18]], [[8, 18]], [[8, 18]], [[8, 12.5], [13.5, 18]], [[8, 16]]];

function doGet() {
  return json({ ok: true, service: SHOP + ' tickets' });
}

function doPost(e) {
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return json({ ok: true }); // spam trap: real visitors never fill this in

    const b = checkBooking(d);
    limitRepeats(b.email, b.phone);

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    let ticket;
    try {
      const sheet = ticketSheet();
      ticket = 'SMB-' + b.date.slice(2).replace(/-/g, '') + '-' + String(sheet.getLastRow()).padStart(4, '0');
      sheet.appendRow([new Date(), ticket, b.name, "'" + b.phone, b.email, b.service, b.price, b.dateText, b.time, 'Booked']);
    } finally {
      lock.releaseLock();
    }

    sendTicket(ticket, b);
    return json({ ok: true, ticket: ticket });
  } catch (err) {
    return json({ ok: false, error: String((err && err.message) || err) });
  }
}

function checkBooking(d) {
  const name = clean(d.name, 80);
  const phone = clean(d.phone, 20);
  const email = clean(d.email, 120).toLowerCase();
  if (!name) throw new Error('Please add your name.');
  if (!/^[+\d][\d\s()-]{6,}$/.test(phone)) throw new Error('Please check your phone number.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Please check your email address.');

  const svc = SERVICES[d.service];
  if (!svc) throw new Error('Please choose a service.');

  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '') || !/^\d{2}:\d{2}$/.test(d.time || '')) throw new Error('Please choose a day and time.');
  const p = d.date.split('-').map(Number);
  const day = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  const todayStr = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const t = todayStr.split('-').map(Number);
  const ahead = Math.round((day - Date.UTC(t[0], t[1] - 1, t[2])) / 864e5);
  if (ahead < 0 || ahead > 7) throw new Error('Bookings are open for the next 7 days.');

  const hm = d.time.split(':').map(Number);
  const start = hm[0] + hm[1] / 60;
  const open = HOURS[day.getUTCDay()].some(function (r) { return start >= r[0] && start + 0.5 <= r[1] + 1e-9; });
  if (!open || hm[1] % 30) throw new Error('That time is outside trading hours.');
  if (ahead === 0) {
    const now = Number(Utilities.formatDate(new Date(), TZ, 'H')) + Number(Utilities.formatDate(new Date(), TZ, 'm')) / 60;
    if (start <= now) throw new Error('That time has already passed. Please pick a later time.');
  }

  const dateText = Utilities.formatDate(new Date(p[0], p[1] - 1, p[2], 12), TZ, 'EEEE, d MMMM yyyy');
  return { name: name, phone: phone, email: email, service: svc[0], price: svc[1], date: d.date, time: d.time, dateText: dateText };
}

// at most 3 bookings per email or phone number in 30 minutes
function limitRepeats(email, phone) {
  const cache = CacheService.getScriptCache();
  [ 'e:' + email, 'p:' + phone.replace(/\D/g, '') ].forEach(function (k) {
    const n = Number(cache.get(k) || 0);
    if (n >= 3) throw new Error('Too many bookings in a short time. Please WhatsApp ' + BARBER + ' on ' + BARBER_PHONE + '.');
    cache.put(k, String(n + 1), 1800);
  });
}

function ticketSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Tickets');
  if (!sh) {
    sh = ss.insertSheet('Tickets');
    sh.appendRow(['Booked at', 'Ticket', 'Name', 'Phone', 'Email', 'Service', 'Price (R)', 'Day', 'Time', 'Status']);
    sh.setFrozenRows(1);
    sh.getRange('1:1').setFontWeight('bold');
  }
  return sh;
}

function sendTicket(ticket, b) {
  const wa = 'https://wa.me/' + BARBER_WHATSAPP + '?text=' + encodeURIComponent('Salam ' + BARBER + ', about my booking ' + ticket + ': ');
  const rows = [['Barber', BARBER], ['Service', b.service], ['Day', b.dateText], ['Time', b.time], ['Name', b.name], ['Phone', b.phone], ['Total', 'R' + b.price]];

  const html =
    '<div style="background:#f4f5f8;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1b2340">' +
    '<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden">' +
    '<div style="background:#1f2b4a;color:#ffffff;text-align:center;padding:26px 20px">' +
    '<div style="color:#ff8a75;letter-spacing:6px;font-size:16px">&#9733;&#9733;&#9733;&#9733;&#9733;</div>' +
    '<div style="font-size:13px;font-weight:bold;margin-top:6px">SA</div>' +
    '<div style="font-family:Georgia,serif;font-size:34px;font-weight:bold;letter-spacing:1px">MOROCCAN</div>' +
    '<div style="font-family:Georgia,serif;font-style:italic;font-size:24px;color:#ff8a75">Barber</div>' +
    '</div>' +
    '<div style="padding:26px 26px 8px">' +
    '<p style="margin:0 0 6px;font-size:18px"><b>Your booking ticket</b></p>' +
    '<p style="margin:0 0 18px;color:#5b6378">Hi ' + esc(b.name) + ', thanks for booking with us. Show this ticket when you arrive.</p>' +
    '<div style="display:inline-block;border:2px dashed #c0392b;border-radius:8px;padding:8px 14px;color:#c0392b;font-size:22px;font-weight:bold;letter-spacing:1px">' + esc(ticket) + '</div>' +
    '<table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:15px">' +
    rows.map(function (r) {
      return '<tr><td style="padding:8px 0;border-bottom:1px solid #e1e4ec;color:#5b6378">' + r[0] + '</td>' +
             '<td style="padding:8px 0;border-bottom:1px solid #e1e4ec;text-align:right;font-weight:bold">' + esc(String(r[1])) + '</td></tr>';
    }).join('') +
    '</table>' +
    '<p style="margin:0 0 18px"><a href="' + wa + '" style="display:inline-block;background:#c0392b;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold">WhatsApp ' + BARBER + ' to change or cancel</a></p>' +
    '<p style="margin:0 0 6px;color:#5b6378;font-size:14px">' + BARBER + ': ' + BARBER_PHONE + '<br>' + ADDRESS + '</p>' +
    '<p style="margin:12px 0 22px;color:#5b6378;font-size:13px;font-style:italic">“Amrek ma tkoul ndemt, dima koul t3alemt.” Never say I regret, always say I learned.</p>' +
    '</div></div></div>';

  const text =
    'Your booking ticket: ' + ticket + '\n\n' +
    rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') +
    '\n\nShow this ticket when you arrive.\nTo change or cancel, WhatsApp ' + BARBER + ' on ' + BARBER_PHONE + '.\n' + ADDRESS + '\n\n' + SHOP;

  const msg = {
    to: b.email,
    subject: 'Your booking ticket ' + ticket + ' – ' + SHOP,
    htmlBody: html,
    body: text,
    name: SHOP
  };
  if (SEND_ME_A_COPY) msg.bcc = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(msg);
}

// Run this once from the editor: it asks for permission and emails a sample ticket to you.
function sendTestTicket() {
  const me = Session.getEffectiveUser().getEmail();
  const ymd = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  sendTicket('SMB-TEST-0000', { name: 'Test client', phone: BARBER_PHONE, email: me, service: 'Men’s fade', price: 180, date: ymd, time: '10:00',
    dateText: Utilities.formatDate(new Date(), TZ, 'EEEE, d MMMM yyyy') });
  ticketSheet();
}

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
