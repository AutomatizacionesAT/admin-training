import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import ExcelJS from 'exceljs';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/components/app/Salas/utils/exportExcel.ts', import.meta.url))],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
});
const module = { exports: {} };
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
  createRequire(new URL('../package.json', import.meta.url)), module, module.exports,
);
const { crearLibroSalas } = module.exports;
const sala = { sede: 'Principal', sala: 'A', tipo: 'ROTATIVA', capacidad: '10', equipos: '10', horario: 'AM' };
const assignment = (campana, inicio, fin, horario = 'EXTRAORDINARIO 08:00 A 12:00', sede = 'Principal', estado = 'APROBADO') => ({
  sala: 'A', sede, campana, formador: 'Formador', coordinador: 'Coordinador',
  fechaInicial: inicio, fechaFin: fin, horario, estadoAsignacion: estado,
});
const assignments = [
  assignment('Primera', '2026-01-01', '2026-01-03'),
  assignment('Segunda', '2026-01-05', '2026-01-07'),
  assignment('Superpuesta', '2026-01-02', '2026-01-04'),
  assignment('Otro horario', '2026-01-08', '2026-01-08', 'EXTRAORDINARIO 13:00 A 17:00'),
  assignment('Otra sede', '2026-01-01', '2026-01-02', undefined, 'Otra'),
  assignment('Pendiente', '2026-01-10', '2026-01-10', undefined, 'Principal', 'PENDIENTE'),
  assignment('Fuera de rango', '2025-01-01', '2025-01-02'),
];
const workbook = crearLibroSalas([sala, { ...sala, sala: 'B' }], assignments, new Date(2026, 0, 10));
const buffer = await workbook.xlsx.writeBuffer();
const reloaded = await new ExcelJS.Workbook().xlsx.load(buffer);
const sheet = reloaded.getWorksheet('Control de Salas');
assert.equal(sheet.getCell('G7').value, '08:00 A 12:00');
assert.equal(sheet.getCell('G8').value, '08:00 A 12:00');
assert.equal(sheet.getCell('G9').value, '13:00 A 17:00');
assert.match(sheet.getCell('H7').value, /^Primera/);
assert.match(sheet.getCell('L7').value, /^Segunda/);
assert.match(sheet.getCell('I8').value, /^Superpuesta/);
assert.match(sheet.getCell('O9').value, /^Otro horario/);
assert.equal(sheet.getCell('H7').fill.fgColor.argb, 'FFA21CAF');
assert.equal(sheet.getCell('C9').master.address, 'C5');
assert.equal(sheet.getCell('B9').master.address, 'B5');
assert.equal(sheet.getCell('J7').master.address, 'H7');
assert.equal(sheet.getCell('J8').master.address, 'I8');
assert.equal(sheet.getCell('C10').value, 'B');
assert.equal(reloaded.getWorksheet('Extraordinarios').rowCount, 7);
console.log('OK: Excel con filas extraordinarias reutilizadas, horarios separados y detalle conservado.');
