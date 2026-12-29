import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/components/app/Salas/utils/asignacionUtils.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { ordenarAsignacionesVigentes, horariosEnConflicto, parseHorarioExtraordinario } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const asignaciones = [
  { fechaFin: '2026-12-27', id: 'pasada' },
  { fechaFin: '2026-12-28', id: 'hoy' },
  { fechaFin: '2027-01-10', id: 'enero' },
  { fechaFin: '30/12/2026', id: 'diciembre' },
  { fechaFin: '', id: 'sin fecha' },
  { fechaFin: 'inválida', id: 'inválida' },
];
const resultado = ordenarAsignacionesVigentes(asignaciones, new Date(2026, 11, 28, 18));
assert.deepEqual(resultado.map(item => item.id), ['enero', 'diciembre', 'hoy']);
assert.equal(asignaciones[0].id, 'pasada');
assert.deepEqual(ordenarAsignacionesVigentes(asignaciones, new Date(2028, 0, 1)), []);
assert.equal(horariosEnConflicto('EXTRAORDINARIO 08:00 A 12:00', 'EXTRAORDINARIO 11:00 A 13:00'), true);
assert.equal(horariosEnConflicto('EXTRAORDINARIO 08:00 A 12:00', 'EXTRAORDINARIO 12:00 A 13:00'), false);
assert.equal(horariosEnConflicto('EXTRAORDINARIO 08:00 A 12:00', '06:00 A 14:00'), false);
assert.equal(parseHorarioExtraordinario('EXTRAORDINARIO 22:00 A 02:00'), null);
console.log('OK: formaciones vigentes, orden descendente y cambio de año.');
