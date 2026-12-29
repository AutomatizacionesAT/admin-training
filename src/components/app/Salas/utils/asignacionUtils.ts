/** Parsea fechas de asignaciones (Sheets gviz, ISO, DD/MM/YYYY…) */
export function parseAsignacionDate(raw: string): Date | null {
  if (!raw) return null;

  const gs = raw.match(/Date\((\d{4}),(\d+),(\d+)\)/);
  if (gs) {
    const d = new Date(+gs[1], +gs[2], +gs[3]);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00`);
    return isNaN(d.getTime()) ? null : d;
  }

  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return new Date(+dmy[3], +dmy[2] - 1, +dmy[1]);

  const ymd = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (ymd) return new Date(+ymd[1], +ymd[2] - 1, +ymd[3]);

  const fb = new Date(raw);
  return isNaN(fb.getTime()) ? null : fb;
}

/** Conserva asignaciones que terminan hoy o después, de la fecha más lejana a la más próxima. */
export function ordenarAsignacionesVigentes<T extends { fechaFin: string }>(asignaciones: T[], hoy = new Date()): T[] {
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
  return asignaciones
    .map(asignacion => ({ asignacion, fecha: parseAsignacionDate(asignacion.fechaFin) }))
    .filter((item): item is { asignacion: T; fecha: Date } => item.fecha !== null && item.fecha.getTime() >= inicioHoy)
    .sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
    .map(item => item.asignacion);
}

/** Valor para `<input type="date">` (YYYY-MM-DD) */
export function toInputDateValue(raw: string): string {
  const d = parseAsignacionDate(raw);
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayMonth(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

/** Tabla: "Desde 11/06 - hasta 15/06" (sin año) */
export function formatAsignacionRango(inicio: string, fin: string): string {
  const s = parseAsignacionDate(inicio);
  const e = parseAsignacionDate(fin);
  if (!s && !e) return '—';
  if (s && !e) return `Desde ${formatDayMonth(s)}`;
  if (!s && e) return `Hasta ${formatDayMonth(e)}`;
  return `Desde ${formatDayMonth(s!)} - hasta ${formatDayMonth(e!)}`;
}
export function parseHorarioExtraordinario(horario: string): { inicio: string; fin: string } | null {
  const match = horario.trim().match(/^EXTRAORDINARIO\s+([01]\d|2[0-3]):([0-5]\d)\s+A\s+([01]\d|2[0-3]):([0-5]\d)$/i);
  if (!match) return null;
  const inicio = `${match[1]}:${match[2]}`;
  const fin = `${match[3]}:${match[4]}`;
  return inicio < fin ? { inicio, fin } : null;
}

export function esExtraordinario(horario: string): boolean {
  return /^EXTRAORDINARIO\b/i.test(horario.trim());
}

export function horariosEnConflicto(a: string, b: string): boolean {
  const extraA = esExtraordinario(a);
  const extraB = esExtraordinario(b);
  if (extraA !== extraB) return false;
  if (!extraA) return a.trim().toUpperCase() === b.trim().toUpperCase();
  const primero = parseHorarioExtraordinario(a);
  const segundo = parseHorarioExtraordinario(b);
  return !!primero && !!segundo && primero.inicio < segundo.fin && segundo.inicio < primero.fin;
}

