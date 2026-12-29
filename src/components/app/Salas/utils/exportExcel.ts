import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { format, addDays, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import { es } from 'date-fns/locale/es';
import { esExtraordinario, parseAsignacionDate, parseHorarioExtraordinario } from './asignacionUtils';
import type { SalaRecord, AsignacionRecord } from './types';

// Constants for colors
const COLORS = {
  headerBg: '112A46',      // Navy
  headerText: 'FFFFFF',
  sedeBg: 'E1E8F0',        // Light gray for SEDE column
  salaRow1Bg: 'FFFFFF',    // White (AM)
  salaRow2Bg: 'FFFFFF',    // White (PM)
  tipoBg: 'E1E8F0',
  capacidadBg: 'FFFF00',   // Yellow
  equiposBg: 'FFFF00',     // Yellow
  horarioBg: 'FFFF00',     // Yellow
  timelineDayBg: '112A46', // Navy for day numbers
  timelineDayText: 'FFFFFF',
  assignmentOrange: 'F37021', // Orange
  assignmentBlue: '005082',   // Blue
  assignmentExtra: 'FFA21CAF', // Fucsia
  extraRowBg: 'FFFAE8FF',
  border: 'A6A6A6',
};

function getBorder() {
  return {
    top: { style: 'thin' as const, color: { argb: COLORS.border } },
    left: { style: 'thin' as const, color: { argb: COLORS.border } },
    bottom: { style: 'thin' as const, color: { argb: COLORS.border } },
    right: { style: 'thin' as const, color: { argb: COLORS.border } },
  };
}

type ExtraBlock = { asignacion: AsignacionRecord; start: number; end: number };
type ExtraLane = { horario: string; blocks: ExtraBlock[] };

/** Agrupa por horario y reutiliza cada fila cuando los días no se superponen. */
export function agruparExtraordinarios(asignaciones: AsignacionRecord[], days: Date[]): ExtraLane[] {
  const dayKeys = days.map(day => format(day, 'yyyy-MM-dd'));
  const groups = new Map<string, ExtraBlock[]>();
  for (const asignacion of asignaciones) {
    if (!esExtraordinario(asignacion.horario) ||
        !['APROBADA', 'APROBADO', 'CONFIRMADO'].includes(asignacion.estadoAsignacion)) continue;
    const horario = parseHorarioExtraordinario(asignacion.horario);
    const inicio = parseAsignacionDate(asignacion.fechaInicial);
    const fin = parseAsignacionDate(asignacion.fechaFin);
    if (!horario || !inicio || !fin || inicio > fin || dayKeys.length === 0) continue;
    const from = format(inicio, 'yyyy-MM-dd');
    const to = format(fin, 'yyyy-MM-dd');
    const start = dayKeys.findIndex(day => day >= from && day <= to);
    if (start < 0) continue;
    let end = start;
    while (end + 1 < dayKeys.length && dayKeys[end + 1] <= to) end++;
    const key = `${horario.inicio} A ${horario.fin}`;
    const blocks = groups.get(key) ?? [];
    blocks.push({ asignacion, start, end });
    groups.set(key, blocks);
  }

  const lanes: ExtraLane[] = [];
  for (const [horario, blocks] of groups) {
    const groupLanes: ExtraLane[] = [];
    blocks.sort((a, b) => a.start - b.start || a.end - b.end);
    for (const block of blocks) {
      let lane = groupLanes.find(item => item.blocks[item.blocks.length - 1].end < block.start);
      if (!lane) {
        lane = { horario, blocks: [] };
        groupLanes.push(lane);
      }
      lane.blocks.push(block);
    }
    lanes.push(...groupLanes);
  }
  return lanes;
}

export function crearLibroSalas(salas: SalaRecord[], asignaciones: AsignacionRecord[], today = new Date()) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Admin Training';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Control de Salas', {
    views: [{ state: 'frozen', ySplit: 4, xSplit: 7 }] // Freeze panes
  });

  // Calculate timeline date range
  // We'll show from the 1st of current month to end of next month
  const startDate = startOfMonth(today);
  const endDate = endOfMonth(addDays(today, 60)); // ~2 months
  const days = eachDayOfInterval({ start: startDate, end: endDate });

  // ─── Setup Columns ──────────────────────────────────────────────────────────
  sheet.columns = [
    { header: '', key: 'colA', width: 2 }, // Empty spacer
    { header: 'SEDE', key: 'sede', width: 12 },
    { header: 'SALA', key: 'sala', width: 45 },
    { header: 'TIPO', key: 'tipo', width: 15 },
    { header: 'CAPACIDAD', key: 'cap', width: 12 },
    { header: 'EQUIPOS', key: 'eq', width: 10 },
    { header: 'HORARIO', key: 'horario', width: 20 },
    // Then all days
    ...days.map(d => ({ header: format(d, 'd'), key: `d_${format(d, 'yyyy-MM-dd')}`, width: 4 }))
  ];

  // ─── Title Row ──────────────────────────────────────────────────────────────
  sheet.mergeCells('B2:G3');
  const titleCell = sheet.getCell('B2');
  titleCell.value = 'CONTROL DE SALAS 2026';
  titleCell.font = { name: 'Arial', size: 22, bold: true, color: { argb: COLORS.headerText } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

  // ─── Timeline Months Headers (Row 2 and 3) ──────────────────────────────────
  let currentMonthStr = '';
  let monthStartCol = 8; // Column H is 8

  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const mStr = format(d, 'MMMM', { locale: es }).toUpperCase();
    const colNum = 8 + i;

    // Add letters for days (M, J, V, S, D, L, M) in Row 3
    const dayLetterCell = sheet.getCell(3, colNum);
    dayLetterCell.value = format(d, 'eeeee', { locale: es }).toUpperCase(); // Initial of day
    dayLetterCell.font = { name: 'Arial', size: 8, bold: true };
    dayLetterCell.alignment = { vertical: 'middle', horizontal: 'center' };
    dayLetterCell.border = getBorder();

    if (mStr !== currentMonthStr) {
      if (currentMonthStr !== '') {
        sheet.mergeCells(2, monthStartCol, 2, colNum - 1);
        const mc = sheet.getCell(2, monthStartCol);
        mc.value = currentMonthStr;
        mc.font = { name: 'Arial', size: 10, bold: true };
        mc.alignment = { vertical: 'middle', horizontal: 'center' };
        mc.border = getBorder();
      }
      currentMonthStr = mStr;
      monthStartCol = colNum;
    }
  }
  // Last month merge
  if (days.length > 0) {
    sheet.mergeCells(2, monthStartCol, 2, 7 + days.length);
    const mcLast = sheet.getCell(2, monthStartCol);
    mcLast.value = currentMonthStr;
    mcLast.font = { name: 'Arial', size: 10, bold: true };
    mcLast.alignment = { vertical: 'middle', horizontal: 'center' };
    mcLast.border = getBorder();
  }

  // ─── Headers (Row 4) ────────────────────────────────────────────────────────
  const headers = ['SEDE', 'SALA', 'TIPO', 'CAPACIDAD', 'EQUIPOS', 'HORARIO'];
  headers.forEach((h, i) => {
    const c = sheet.getCell(4, i + 2);
    c.value = h;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '6CA0DC' } }; // Light blue for headers
    c.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = getBorder();
  });

  days.forEach((d, i) => {
    const c = sheet.getCell(4, i + 8);
    c.value = format(d, 'd');
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.timelineDayBg } };
    c.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = getBorder();
  });

  // ─── Data Rows ──────────────────────────────────────────────────────────────
  let currentRow = 5;

  // Agrupar salas por sede usando Map para preservar el orden de inserción del catálogo
  const salasBySede = new Map<string, SalaRecord[]>();
  salas.forEach(s => {
    const sede = s.sede || 'SIN SEDE';
    if (!salasBySede.has(sede)) salasBySede.set(sede, []);
    salasBySede.get(sede)!.push(s);
  });

  salasBySede.forEach((sedesalas, sede) => {
    const startRowSede = currentRow;
    // Deduplicar por nombre de sala preservando el orden original del catálogo
    // (primera aparición gana — que es la fila AM)
    const seen = new Set<string>();
    const salasSede: SalaRecord[] = [];
    sedesalas.forEach(s => {
      const key = s.sala.trim().toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        salasSede.push(s);
      }
    });

    salasSede.forEach(sala => {
      const extras = agruparExtraordinarios(asignaciones.filter(a => a.sala.trim().toUpperCase() === sala.sala.trim().toUpperCase() &&
        a.sede.trim().toUpperCase() === sede.trim().toUpperCase()), days);
      const lastRoomRow = currentRow + 1 + extras.length;
      // ── Altura fija para ambas filas (AM y PM) ──────────────────────────────
      sheet.getRow(currentRow).height = 18;
      sheet.getRow(currentRow + 1).height = 18;

      // SALA
      sheet.mergeCells(currentRow, 3, lastRoomRow, 3);
      const cSala = sheet.getCell(currentRow, 3);
      cSala.value = sala.sala.toUpperCase();
      cSala.font = { name: 'Arial', size: 8, bold: true };
      cSala.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
      cSala.border = getBorder();

      // TIPO
      sheet.mergeCells(currentRow, 4, lastRoomRow, 4);
      const cTipo = sheet.getCell(currentRow, 4);
      cTipo.value = sala.tipo.toUpperCase();
      cTipo.font = { name: 'Arial', size: 8 };
      cTipo.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
      cTipo.border = getBorder();

      // CAPACIDAD
      const capAm = sheet.getCell(currentRow, 5);
      capAm.value = sala.capacidad;
      capAm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.capacidadBg } };
      capAm.border = getBorder();
      capAm.font = { size: 9, bold: true };
      capAm.alignment = { horizontal: 'center', vertical: 'middle' };

      const capPm = sheet.getCell(currentRow + 1, 5);
      capPm.value = sala.capacidad;
      capPm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '8EAADB' } };
      capPm.border = getBorder();
      capPm.font = { size: 9, bold: true };
      capPm.alignment = { horizontal: 'center', vertical: 'middle' };

      // EQUIPOS
      const eqAm = sheet.getCell(currentRow, 6);
      eqAm.value = sala.equipos;
      eqAm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.equiposBg } };
      eqAm.border = getBorder();
      eqAm.font = { size: 9, bold: true };
      eqAm.alignment = { horizontal: 'center', vertical: 'middle' };

      const eqPm = sheet.getCell(currentRow + 1, 6);
      eqPm.value = sala.equipos;
      eqPm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '8EAADB' } };
      eqPm.border = getBorder();
      eqPm.font = { size: 9, bold: true };
      eqPm.alignment = { horizontal: 'center', vertical: 'middle' };

      // HORARIO
      const hAm = sheet.getCell(currentRow, 7);
      hAm.value = '06:00 A 14:00';
      hAm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.horarioBg } };
      hAm.border = getBorder();
      hAm.font = { size: 8, bold: true };
      hAm.alignment = { horizontal: 'center', vertical: 'middle', wrapText: false };

      const hPm = sheet.getCell(currentRow + 1, 7);
      hPm.value = '14:00 A 22:00';
      hPm.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '8EAADB' } };
      hPm.border = getBorder();
      hPm.font = { size: 8, bold: true };
      hPm.alignment = { horizontal: 'center', vertical: 'middle', wrapText: false };

      // Grid lines para timeline (todas las celdas sin wrap)
      days.forEach((_, i) => {
        const dAm = sheet.getCell(currentRow, i + 8);
        dAm.border = getBorder();
        dAm.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
        const dPm = sheet.getCell(currentRow + 1, i + 8);
        dPm.border = getBorder();
        dPm.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
      });

      // ─── Asignaciones Mapping ──────────────────────────────────────────────
      const asigsSala = asignaciones.filter(a =>
        a.sala === sala.sala &&
        a.sede === sede &&
        !esExtraordinario(a.horario) &&
        (a.estadoAsignacion === 'APROBADA' || a.estadoAsignacion === 'APROBADO' || a.estadoAsignacion === 'CONFIRMADO')
      );

      asigsSala.forEach(asig => {
        try {
          const asigStart = parseAsignacionDate(asig.fechaInicial);
          const asigEnd = parseAsignacionDate(asig.fechaFin);

          if (!asigStart || isNaN(asigStart.getTime()) || !asigEnd || isNaN(asigEnd.getTime())) return;

          let colStart = -1;
          let colEnd = -1;

          for (let i = 0; i < days.length; i++) {
            const dStr = format(days[i], 'yyyy-MM-dd');
            const startStr = format(asigStart, 'yyyy-MM-dd');
            const endStr = format(asigEnd, 'yyyy-MM-dd');

            if (colStart === -1 && dStr >= startStr && dStr <= endStr) colStart = i + 8;
            if (colStart !== -1 && dStr >= startStr && dStr <= endStr) colEnd = i + 8;
          }

          if (colStart === -1 || colEnd === -1) return;

          const h = (asig.horario || '').trim();
          const isPM = h.startsWith('14') || h.startsWith('15') || h.startsWith('16') || /^1[456]:/.test(h);
          const targetRow = isPM ? currentRow + 1 : currentRow;
          const fgColor = isPM ? COLORS.assignmentBlue : COLORS.assignmentOrange;

          // Texto compacto: campaña | formador | horario
          const label = `${asig.campana || ''} | ${asig.formador || ''} | ${asig.horario || ''}`;

          // Merge siempre (incluso celda única) para que nunca haga wrap
          try {
            if (colStart === colEnd) {
              // celda individual — solo pintamos sin merge
              const c = sheet.getCell(targetRow, colStart);
              if (!c.isMerged) {
                c.value = label;
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor } };
                c.font = { name: 'Arial', size: 7, bold: true, color: { argb: 'FFFFFF' } };
                c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false, shrinkToFit: true };
              }
            } else {
              // Rango: intentar merge; si hay conflicto de celdas ya mergeadas dividimos el bloque
              let rangeStart = colStart;
              for (let col = colStart; col <= colEnd; col++) {
                const c = sheet.getCell(targetRow, col);
                const isLast = col === colEnd;
                if (c.isMerged || isLast) {
                  const mergeEnd = c.isMerged ? col - 1 : col;
                  if (rangeStart <= mergeEnd) {
                    try {
                      if (rangeStart < mergeEnd) {
                        sheet.mergeCells(targetRow, rangeStart, targetRow, mergeEnd);
                      }
                      const blockCell = sheet.getCell(targetRow, rangeStart);
                      blockCell.value = label;
                      blockCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor } };
                      blockCell.font = { name: 'Arial', size: 7, bold: true, color: { argb: 'FFFFFF' } };
                      blockCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false, shrinkToFit: true };
                    } catch { /* ignorar conflicto */ }
                  }
                  rangeStart = col + 1;
                }
              }
            }
          } catch {
            // fallback: pintar celda a celda sin merge
            for (let col = colStart; col <= colEnd; col++) {
              try {
                const c = sheet.getCell(targetRow, col);
                if (!c.isMerged) {
                  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor } };
                  if (col === colStart) {
                    c.value = label;
                    c.font = { name: 'Arial', size: 7, bold: true, color: { argb: 'FFFFFF' } };
                    c.alignment = { vertical: 'middle', horizontal: 'left', wrapText: false, shrinkToFit: true };
                  }
                }
              } catch { /* ignorar */ }
            }
          }
        } catch (e) {
          console.error('Error exporting asignacion:', e, asig);
        }
      });

      extras.forEach((lane, index) => {
        const row = currentRow + 2 + index;
        sheet.getRow(row).height = 18;
        [sala.capacidad, sala.equipos, lane.horario].forEach((value, column) => {
          const cell = sheet.getCell(row, column + 5);
          cell.value = value;
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.extraRowBg } };
          cell.border = getBorder();
          cell.font = { size: 8, bold: true, color: { argb: 'FF701A75' } };
          cell.alignment = { horizontal: 'center', vertical: 'middle', shrinkToFit: true };
        });
        days.forEach((_, i) => {
          const cell = sheet.getCell(row, i + 8);
          cell.border = getBorder();
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
        });
        for (const { asignacion, start, end } of lane.blocks) {
          const colStart = start + 8;
          const colEnd = end + 8;
          if (colStart < colEnd) sheet.mergeCells(row, colStart, row, colEnd);
          const cell = sheet.getCell(row, colStart);
          const label = `${asignacion.campana || ''} | ${asignacion.formador || ''} | ${lane.horario}`;
          cell.value = label;
          cell.note = label;
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.assignmentExtra } };
          cell.font = { name: 'Arial', size: 7, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false, shrinkToFit: true };
        }
      });
      currentRow = lastRoomRow + 1;
    });

    // Merge SEDE
    if (currentRow > startRowSede) {
      sheet.mergeCells(startRowSede, 2, currentRow - 1, 2);
      const cellSede = sheet.getCell(startRowSede, 2);
      cellSede.value = sede.toUpperCase();
      cellSede.font = { name: 'Arial', size: 14, bold: true };
      cellSede.alignment = { vertical: 'middle', horizontal: 'center', textRotation: 90 };
      cellSede.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.sedeBg } };
      cellSede.border = getBorder();
    }
  });

  // Una fila por asignación evita perder extraordinarios que comparten un día.
  const extraSheet = workbook.addWorksheet('Extraordinarios');
  extraSheet.columns = [
    { header: 'SEDE', key: 'sede', width: 20 },
    { header: 'SALA', key: 'sala', width: 30 },
    { header: 'FECHA INICIO', key: 'inicio', width: 16 },
    { header: 'FECHA FIN', key: 'fin', width: 16 },
    { header: 'HORARIO', key: 'horario', width: 32 },
    { header: 'CAMPAÑA', key: 'campana', width: 30 },
    { header: 'FORMADOR', key: 'formador', width: 30 },
    { header: 'COORDINADOR', key: 'coordinador', width: 30 },
  ];
  extraSheet.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA21CAF' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  });
  asignaciones.filter(a => esExtraordinario(a.horario) && ['APROBADA', 'APROBADO', 'CONFIRMADO'].includes(a.estadoAsignacion)).forEach(a => {
    extraSheet.addRow({ sede: a.sede, sala: a.sala, inicio: a.fechaInicial, fin: a.fechaFin, horario: a.horario,
      campana: a.campana, formador: a.formador, coordinador: a.coordinador });
  });
  extraSheet.views = [{ state: 'frozen', ySplit: 1 }];

  return workbook;
}

export async function exportToExcel(salas: SalaRecord[], asignaciones: AsignacionRecord[]) {
  const workbook = crearLibroSalas(salas, asignaciones);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Formato_Seguridad_Salas_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
}
