/* Mi agenda: lee tu Google Calendar y añade eventos. Solo responde a quien tenga la clave. */
var CLAVE = 'PON_AQUI_TU_CLAVE';

function salida_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function dia_(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function doGet() { return salida_({ ok: true }); }

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    if (CLAVE.length < 16 || b.clave !== CLAVE) return salida_({ error: 'clave' });
    if (b.accion === 'calendarios') return salida_({ calendarios: CalendarApp.getAllCalendars().map(function (c) { return { id: c.getId(), summary: c.getName() }; }) });
    if (b.accion === 'eventos') {
      var r = {}, desde = new Date(b.desde), hasta = new Date(b.hasta);
      b.cals.slice(0, 20).forEach(function (id) {
        var c = CalendarApp.getCalendarById(id);
        if (c) r[id] = c.getEvents(desde, hasta).map(function (v) { return evento_(v, id); });
      });
      return salida_({ eventos: r });
    }
    if (b.accion === 'crear') {
      var c = CalendarApp.getDefaultCalendar(), p = b.dia.split('-'), v;
      if (b.todo) v = c.createAllDayEvent(b.titulo, new Date(+p[0], +p[1] - 1, +p[2]));
      else v = c.createEvent(b.titulo, new Date(b.ini), new Date(b.fin));
      if (b.color) v.setColor(b.color);
      return salida_({ ok: true });
    }
    return salida_({ error: 'accion' });
  } catch (x) { return salida_({ error: String(x && x.message || x) }); }
}

function evento_(v, cal) {
  var t = v.isAllDayEvent(), o = { id: v.getId() + '_' + v.getStartTime().getTime(), summary: v.getTitle(), location: v.getLocation(), colorId: v.getColor() };
  o.start = t ? { date: dia_(v.getAllDayStartDate()) } : { dateTime: v.getStartTime().toISOString() };
  o.end = t ? { date: dia_(v.getAllDayEndDate()) } : { dateTime: v.getEndTime().toISOString() };
  if (!v.isRecurringEvent()) o.htmlLink = 'https://www.google.com/calendar/event?eid=' + Utilities.base64Encode(v.getId().split('@')[0] + ' ' + cal).replace(/=+$/, '');
  return o;
}

/* Ejecuta esta función una vez para que Google te pida los permisos. */
function permisos() { Logger.log(CalendarApp.getAllCalendars().length + ' calendarios'); }
