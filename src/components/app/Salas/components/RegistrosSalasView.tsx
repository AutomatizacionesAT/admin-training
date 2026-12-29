import { useState, type FormEvent } from 'react';
import { Plus, Pencil } from 'lucide-react';
import type { SalaRecord, NovedadRecord, InventarioRecord } from '../utils/types';
import { saveNovedad, saveInventario } from '../utils/fetchData';
import { toInputDateValue } from '../utils/asignacionUtils';

type Props = {
  mode: 'novedades' | 'inventario';
  salas: SalaRecord[];
  novedades: NovedadRecord[];
  inventario: InventarioRecord[];
  canEdit: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
};
type RecordItem = NovedadRecord | InventarioRecord;
const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-2 focus:outline-orange-500';
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const unique = (items: string[]) => [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

export default function RegistrosSalasView({ mode, salas, novedades, inventario, canEdit, error, onRefresh }: Props) {
  const [sede, setSede] = useState('');
  const [sala, setSala] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<RecordItem | 'new' | null>(null);
  const [form, setForm] = useState({ sede: '', sala: '', fecha: '', procedimiento: '', equipo: '', cantidad: '', seriales: '', novedad: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const records: RecordItem[] = mode === 'novedades' ? novedades : inventario;
  const sedes = unique([...salas.map(s => s.sede), ...records.map(r => r.sede)]);
  const salaOptions = unique(records.filter(r => !sede || norm(r.sede) === norm(sede)).map(r => r.sala));
  const formSalas = unique(salas.filter(s => norm(s.sede) === norm(form.sede)).map(s => s.sala));
  const filtered = records.filter(r => {
    if (sede && norm(r.sede) !== norm(sede)) return false;
    if (sala && norm(r.sala) !== norm(sala)) return false;
    if ('procedimiento' in r) {
      const date = toInputDateValue(r.fecha);
      if ((desde && (!date || date < desde)) || (hasta && (!date || date > hasta))) return false;
      if (query && !norm(r.procedimiento).includes(norm(query))) return false;
    } else if (query && !norm(`${r.equipo} ${r.seriales} ${r.novedad}`).includes(norm(query))) return false;
    return true;
  });
  const grouped = (() => {
    const groups = new Map<string, { sede: string; sala: string; totals: Map<string, number>; items: InventarioRecord[] }>();
    for (const item of filtered) {
      if (!('equipo' in item)) continue;
      const key = JSON.stringify([norm(item.sede), norm(item.sala)]);
      if (!groups.has(key)) groups.set(key, { sede: item.sede, sala: item.sala, totals: new Map(), items: [] });
      const group = groups.get(key)!;
      group.items.push(item);
      group.totals.set(item.equipo || 'Sin equipo', (group.totals.get(item.equipo || 'Sin equipo') || 0) + (Number(item.cantidad) || 0));
    }
    return [...groups.values()];
  })();

  const open = (item: RecordItem | 'new') => {
    setForm({ sede: item === 'new' ? '' : item.sede, sala: item === 'new' ? '' : item.sala,
      fecha: item !== 'new' && 'fecha' in item ? toInputDateValue(item.fecha) : '',
      procedimiento: item !== 'new' && 'procedimiento' in item ? item.procedimiento : '',
      equipo: item !== 'new' && 'equipo' in item ? item.equipo : '',
      cantidad: item !== 'new' && 'cantidad' in item ? item.cantidad : '',
      seriales: item !== 'new' && 'seriales' in item ? item.seriales : '',
      novedad: item !== 'new' && 'novedad' in item ? item.novedad : '' });
    setFormError('');
    setSuccess('');
    setEditing(item);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (mode === 'novedades') {
        await saveNovedad({ sala: form.sala, sede: form.sede, fecha: form.fecha, procedimiento: form.procedimiento },
          editing !== 'new' && editing && 'procedimiento' in editing ? editing : undefined);
      } else {
        await saveInventario({ sala: form.sala, sede: form.sede, equipo: form.equipo, cantidad: form.cantidad, seriales: form.seriales, novedad: form.novedad },
          editing !== 'new' && editing && 'equipo' in editing ? editing : undefined);
      }
      setEditing(null);
      setSuccess('Registro guardado. Actualizando datos…');
      await onRefresh();
      setSuccess('Registro guardado correctamente.');
    } catch (err) {
      if (editing === null) setSuccess('Se guardó el registro, pero no se pudo actualizar la vista. Usa el botón Actualizar.');
      else setFormError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally { setSaving(false); }
  };
  const title = mode === 'novedades' ? 'Infraestructura' : 'Inventario';
  const editButton = (item: RecordItem) => canEdit && <button type="button" onClick={() => open(item)} className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"><Pencil className="h-4 w-4" />Modificar</button>;
  return <section className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="text-xl font-extrabold text-slate-800">{title}</h2><p className="mt-1 text-sm text-slate-500">{mode === 'novedades' ? 'Novedades y procedimientos registrados por sala.' : 'Equipos y novedades agrupados por sede y sala.'}</p></div>
      {canEdit && !error && <button type="button" onClick={() => open('new')} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700"><Plus className="h-4 w-4" />Agregar {mode === 'novedades' ? 'novedad' : 'inventario'}</button>}
    </div>
    {error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">No se pudieron consultar los datos: {error}. Usa Actualizar para reintentar.</p> : <>
      {success && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-bold text-slate-600">Sede<select className={`${inputClass} mt-1`} value={sede} onChange={e => { setSede(e.target.value); setSala(''); }}><option value="">Todas</option>{sedes.map(v => <option key={v}>{v}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-600">Sala<select className={`${inputClass} mt-1`} value={sala} onChange={e => setSala(e.target.value)}><option value="">Todas</option>{salaOptions.map(v => <option key={v}>{v}</option>)}</select></label>
        {mode === 'novedades' && <><label className="text-xs font-bold text-slate-600">Desde<input type="date" className={`${inputClass} mt-1`} value={desde} onChange={e => setDesde(e.target.value)} /></label><label className="text-xs font-bold text-slate-600">Hasta<input type="date" className={`${inputClass} mt-1`} value={hasta} onChange={e => setHasta(e.target.value)} /></label></>}
        <label className="text-xs font-bold text-slate-600">{mode === 'novedades' ? 'Buscar en procedimiento' : 'Buscar equipo, serial o novedad'}<input className={`${inputClass} mt-1`} value={query} onChange={e => setQuery(e.target.value)} /></label>
      </div>
      {filtered.length === 0 ? <p className="rounded-xl bg-white p-6 text-sm text-slate-500">No hay registros para los filtros seleccionados.</p> : mode === 'novedades' ?
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Sala', 'Sede', 'Fecha', 'Procedimiento', ...(canEdit ? ['Acción'] : [])].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody>{(filtered as NovedadRecord[]).map(r => <tr key={r.rowIndex} className="border-t border-slate-100"><td className="px-4 py-3 font-semibold">{r.sala || '—'}</td><td className="px-4 py-3">{r.sede || '—'}</td><td className="px-4 py-3 whitespace-nowrap">{r.fecha || '—'}</td><td className="min-w-48 whitespace-pre-wrap px-4 py-3">{r.procedimiento || '—'}</td>{canEdit && <td className="px-4 py-3">{editButton(r)}</td>}</tr>)}</tbody></table></div> :
        <div className="space-y-4">{grouped.map(group => <article key={JSON.stringify([group.sede, group.sala])} className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><header className="flex flex-wrap items-baseline justify-between gap-2 bg-slate-50 px-4 py-3"><h3 className="font-bold text-slate-800">{group.sala || 'Sin sala'} <span className="font-normal text-slate-500">· {group.sede || 'Sin sede'}</span></h3><p className="text-sm text-slate-600">{[...group.totals].map(([name, count]) => `${name}: ${count}`).join(' · ')}</p></header><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr>{['Equipo', 'Cantidad', 'Seriales', 'Novedad', ...(canEdit ? ['Acción'] : [])].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody>{group.items.map(r => <tr key={r.rowIndex} className="border-t border-slate-100"><td className="px-4 py-3 font-semibold">{r.equipo || '—'}</td><td className="px-4 py-3 tabular-nums">{r.cantidad || '—'}</td><td className="whitespace-pre-wrap px-4 py-3">{r.seriales || '—'}</td><td className="whitespace-pre-wrap px-4 py-3">{r.novedad || '—'}</td>{canEdit && <td className="px-4 py-3">{editButton(r)}</td>}</tr>)}</tbody></table></div></article>)}</div>}
    </>}
    {editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="registro-title"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
      <h3 id="registro-title" className="text-lg font-bold text-slate-900">{editing === 'new' ? 'Agregar' : 'Modificar'} {mode === 'novedades' ? 'novedad' : 'inventario'}</h3>
      <label className="block text-sm font-semibold text-slate-700">Sede *<select required className={`${inputClass} mt-1`} value={form.sede} onChange={e => setForm({ ...form, sede: e.target.value, sala: '' })}><option value="">Selecciona una sede</option>{unique([...salas.map(s => s.sede), form.sede]).map(v => <option key={v}>{v}</option>)}</select></label>
      <label className="block text-sm font-semibold text-slate-700">Sala *<select required className={`${inputClass} mt-1`} value={form.sala} onChange={e => setForm({ ...form, sala: e.target.value })} disabled={!form.sede}><option value="">Selecciona una sala</option>{unique([...formSalas, form.sala]).map(v => <option key={v}>{v}</option>)}</select></label>
      {mode === 'novedades' ? <><label className="block text-sm font-semibold text-slate-700">Fecha *<input required type="date" className={`${inputClass} mt-1`} value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} /></label><label className="block text-sm font-semibold text-slate-700">Procedimiento *<textarea required className={`${inputClass} mt-1`} rows={3} value={form.procedimiento} onChange={e => setForm({ ...form, procedimiento: e.target.value })} /></label></> : <>
        <label className="block text-sm font-semibold text-slate-700">Equipo *<input required className={`${inputClass} mt-1`} value={form.equipo} onChange={e => setForm({ ...form, equipo: e.target.value })} /></label>
        <label className="block text-sm font-semibold text-slate-700">Cantidad *<input required type="number" min="0" step="1" className={`${inputClass} mt-1`} value={form.cantidad} onChange={e => setForm({ ...form, cantidad: e.target.value })} /></label>
        <label className="block text-sm font-semibold text-slate-700">Seriales<textarea className={`${inputClass} mt-1`} value={form.seriales} onChange={e => setForm({ ...form, seriales: e.target.value })} /></label>
        <label className="block text-sm font-semibold text-slate-700">Novedad<textarea className={`${inputClass} mt-1`} value={form.novedad} onChange={e => setForm({ ...form, novedad: e.target.value })} /></label>
      </>}
      {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
      <div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setEditing(null)} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600">Cancelar</button><button disabled={saving} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button></div>
    </form></div>}
  </section>;
}
