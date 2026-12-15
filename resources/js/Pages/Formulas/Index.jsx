import React, { useState, useMemo } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage } from '@inertiajs/react';

const emptyItem = (mode = 'existing') => ({
    mode,
    resource_id: '',
    name: '',
    type: 'material',
    quantity: '',
    unit: 'u.',
    percentage: '',
    detail: '',
    showReferenceFields: false,
    reference_unit_value: '',
    reference_purchase_unit: '',
    reference_conversion_factor: '1',
    reference_acquisition_cost: '',
    reference_useful_life_months: '',
    reference_monthly_hours: '',
});

export default function Index({ auth, formulas = [], resources = [], works = [] }) {
    const { flash } = usePage().props;

    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');
    const [editingId, setEditingId] = useState(null);

    const form = useForm({
        title: '',
        type: 'formula',
        trade: '',
        steps: '',
        times: '',
        notes: '',
        work_ids: [],
        items: [emptyItem('existing')],
    });

    const typeLabels = {
        formula: 'Fórmula',
        receta: 'Receta',
        procedimiento: 'Procedimiento',
    };

    const resourceTypeLabels = {
        material: 'Material',
        labor: 'Mano de obra',
        asset: 'Herramienta / Equipo',
        service: 'Servicio',
        extra: 'Extra',
    };

    const filteredFormulas = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return (formulas || []).filter((item) => {
            const matchesType = typeFilter === 'all' || item.type === typeFilter;
            if (!matchesType) return false;
            if (!q) return true;

            const itemsText = (item.items || [])
                .map((i) => [i.name, i.type, i.quantity, i.unit, i.percentage, i.detail].filter(Boolean).join(' '))
                .join(' ');
            const worksText = (item.works || []).map((w) => w.name).join(' ');

            const haystack = [
                item.title,
                item.trade,
                typeLabels[item.type],
                item.steps,
                item.times,
                item.notes,
                itemsText,
                worksText,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return haystack.includes(q);
        });
    }, [formulas, searchTerm, typeFilter]);

    const resetEditor = () => {
        setEditingId(null);
        form.reset();
        form.setData({
            title: '',
            type: 'formula',
            trade: '',
            steps: '',
            times: '',
            notes: '',
            work_ids: [],
            items: [emptyItem('existing')],
        });
    };

    const handleEdit = (item) => {
        setEditingId(item.id);
        const mappedItems = (item.items || []).length > 0
            ? item.items.map((i) => ({
                mode: i.resource_id ? 'existing' : 'text',
                resource_id: i.resource_id || '',
                name: i.name || '',
                type: i.type || 'material',
                quantity: i.quantity ?? '',
                unit: i.unit || 'u.',
                percentage: i.percentage ?? '',
                detail: i.detail || '',
                showReferenceFields: false,
                reference_unit_value: '',
                reference_purchase_unit: '',
                reference_conversion_factor: '1',
                reference_acquisition_cost: '',
                reference_useful_life_months: '',
                reference_monthly_hours: '',
            }))
            : [emptyItem('existing')];

        form.setData({
            title: item.title || '',
            type: item.type || 'formula',
            trade: item.trade || '',
            steps: item.steps || '',
            times: item.times || '',
            notes: item.notes || '',
            work_ids: (item.works || []).map((w) => w.id),
            items: mappedItems,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleDelete = (item) => {
        if (!confirm(`¿Eliminar "${item.title}"?`)) return;
        form.delete(route('formulas.destroy', item.id), {
            preserveScroll: true,
            onSuccess: () => {
                if (editingId === item.id) {
                    resetEditor();
                }
            },
        });
    };

    const toggleWorkId = (workId) => {
        const idNum = Number(workId);
        const current = new Set((form.data.work_ids || []).map(Number));
        if (current.has(idNum)) {
            current.delete(idNum);
        } else {
            current.add(idNum);
        }
        form.setData('work_ids', Array.from(current));
    };

    const addItemRow = (mode = 'existing') => {
        form.setData('items', [...(form.data.items || []), emptyItem(mode)]);
    };

    const removeItemRow = (index) => {
        const next = (form.data.items || []).filter((_, i) => i !== index);
        form.setData('items', next.length > 0 ? next : [emptyItem('existing')]);
    };

    const updateItemField = (index, field, value) => {
        const next = [...(form.data.items || [])];
        next[index] = { ...next[index], [field]: value };
        form.setData('items', next);
    };

    const handleSelectExistingResource = (index, resourceId) => {
        const found = (resources || []).find((r) => Number(r.id) === Number(resourceId));
        const next = [...(form.data.items || [])];
        if (!found) {
            next[index] = { ...next[index], resource_id: '', name: '' };
            form.setData('items', next);
            return;
        }
        next[index] = {
            ...next[index],
            mode: 'existing',
            resource_id: found.id,
            name: found.name,
            type: found.type || 'material',
            unit: next[index].unit && next[index].unit !== 'u.' ? next[index].unit : (found.use_unit || 'u.'),
        };
        form.setData('items', next);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (editingId) {
            form.put(route('formulas.update', editingId), {
                preserveScroll: true,
                onSuccess: () => resetEditor(),
            });
        } else {
            form.post(route('formulas.store'), {
                preserveScroll: true,
                onSuccess: () => resetEditor(),
            });
        }
    };

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                        <h2 className="font-bold text-2xl text-slate-900 tracking-tight">
                            Fórmulas, Recetas y Procedimientos
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Dosificaciones, mezclas y protocolos técnicos vinculados a trabajos y disponibles para consulta IA
                        </p>
                    </div>
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetEditor}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                        >
                            Cancelar edición
                        </button>
                    )}
                </div>
            }
        >
            <Head title="Fórmulas y Recetas" />

            <div className="py-8 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                {flash?.success && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
                        {flash.success}
                    </div>
                )}

                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                    <span className="text-sm leading-none mt-0.5" aria-hidden="true">🔒</span>
                    <p className="leading-relaxed">
                        <strong className="font-semibold">Tus fórmulas y recetas son estrictamente privadas y de uso exclusivo de tu cuenta.</strong>{' '}
                        No se comparten ni se publican con otros usuarios.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5">
                    <h3 className="text-base font-bold text-slate-900">
                        {editingId ? 'Editar registro técnico' : 'Cargar fórmula, receta o procedimiento'}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        <div className="sm:col-span-5">
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Título
                            </label>
                            <input
                                type="text"
                                value={form.data.title}
                                onChange={(e) => form.setData('title', e.target.value)}
                                placeholder="ej. Revoque fino a la cal con pigmento"
                                required
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                            {form.errors.title && <p className="text-xs text-red-500 mt-1">{form.errors.title}</p>}
                        </div>

                        <div className="sm:col-span-3">
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Tipo
                            </label>
                            <select
                                value={form.data.type}
                                onChange={(e) => form.setData('type', e.target.value)}
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm bg-slate-50"
                            >
                                <option value="formula">Fórmula</option>
                                <option value="receta">Receta</option>
                                <option value="procedimiento">Procedimiento</option>
                            </select>
                        </div>

                        <div className="sm:col-span-4">
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Rubro / Especialidad
                            </label>
                            <input
                                type="text"
                                value={form.data.trade}
                                onChange={(e) => form.setData('trade', e.target.value)}
                                placeholder="ej. Bioconstrucción, Electricidad"
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>
                    </div>

                    {/* Ítems / Proporciones / Insumos */}
                    <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Proporciones, ingredientes o insumos
                                </h4>
                                <p className="text-xs text-slate-400">
                                    Elegí de tus insumos cargados o creá uno nuevo para guardarlo también en Insumos
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => addItemRow('existing')}
                                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 hover:bg-slate-200 transition"
                                >
                                    + Desde Insumos
                                </button>
                                <button
                                    type="button"
                                    onClick={() => addItemRow('new')}
                                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
                                >
                                    + Crear nuevo insumo
                                </button>
                            </div>
                        </div>

                        <div className="space-y-3">
                            {(form.data.items || []).map((row, idx) => (
                                <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                        {row.mode === 'existing' ? (
                                            <div className="sm:col-span-5">
                                                <select
                                                    value={row.resource_id}
                                                    onChange={(e) => handleSelectExistingResource(idx, e.target.value)}
                                                    className="w-full rounded-xl border-slate-200 bg-white text-sm py-1.5"
                                                >
                                                    <option value="">— Seleccionar insumo existente —</option>
                                                    {(resources || []).map((r) => (
                                                        <option key={r.id} value={r.id}>
                                                            [{resourceTypeLabels[r.type] || r.type}] {r.name} ({r.use_unit || 'u.'})
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="sm:col-span-3">
                                                    <select
                                                        value={row.type}
                                                        onChange={(e) => updateItemField(idx, 'type', e.target.value)}
                                                        className="w-full rounded-xl border-slate-200 bg-white text-xs py-2"
                                                    >
                                                        <option value="material">Material</option>
                                                        <option value="labor">Mano de obra</option>
                                                        <option value="asset">Herramienta / Equipo</option>
                                                        <option value="service">Servicio</option>
                                                        <option value="extra">Extra</option>
                                                    </select>
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <input
                                                        type="text"
                                                        value={row.name}
                                                        onChange={(e) => updateItemField(idx, 'name', e.target.value)}
                                                        placeholder="Nombre insumo"
                                                        className="w-full rounded-xl border-slate-200 bg-white text-sm py-1.5"
                                                    />
                                                </div>
                                            </>
                                        )}

                                        <div className="sm:col-span-2">
                                            <input
                                                type="number"
                                                step="0.001"
                                                min="0"
                                                value={row.quantity}
                                                onChange={(e) => updateItemField(idx, 'quantity', e.target.value)}
                                                placeholder="Cant."
                                                className="w-full rounded-xl border-slate-200 bg-white text-sm py-1.5 font-mono"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <input
                                                type="text"
                                                value={row.unit}
                                                onChange={(e) => updateItemField(idx, 'unit', e.target.value)}
                                                placeholder="Unidad (kg, l, u.)"
                                                className="w-full rounded-xl border-slate-200 bg-white text-sm py-1.5"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max="1000"
                                                value={row.percentage}
                                                onChange={(e) => updateItemField(idx, 'percentage', e.target.value)}
                                                placeholder="% prop."
                                                className="w-full rounded-xl border-slate-200 bg-white text-sm py-1.5 font-mono"
                                            />
                                        </div>

                                        <div className="sm:col-span-1 flex justify-end">
                                            <button
                                                type="button"
                                                onClick={() => removeItemRow(idx)}
                                                className="text-xs font-bold text-red-500 hover:text-red-700 px-2 py-1"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <input
                                            type="text"
                                            value={row.detail}
                                            onChange={(e) => updateItemField(idx, 'detail', e.target.value)}
                                            placeholder="Detalle de proporción o aplicación (ej. tamizada en malla fina, 2 partes sobre 1 de cal)"
                                            className="w-full rounded-xl border-slate-200 bg-white text-xs py-1.5"
                                        />

                                        {row.mode === 'new' && (
                                            <button
                                                type="button"
                                                onClick={() => updateItemField(idx, 'showReferenceFields', !row.showReferenceFields)}
                                                className="text-[11px] font-bold text-indigo-700 hover:underline whitespace-nowrap"
                                            >
                                                {row.showReferenceFields ? 'Ocultar valores de referencia' : '+ Valores de referencia para Insumos'}
                                            </button>
                                        )}
                                    </div>

                                    {row.mode === 'new' && row.showReferenceFields && (
                                        <div className="p-3 rounded-xl bg-white border border-indigo-100 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Valor unit. ref. ($)</span>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={row.reference_unit_value}
                                                    onChange={(e) => updateItemField(idx, 'reference_unit_value', e.target.value)}
                                                    placeholder="0.00"
                                                    className="w-full rounded-lg border-slate-200 text-xs font-mono"
                                                />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Unid. compra</span>
                                                <input
                                                    type="text"
                                                    value={row.reference_purchase_unit}
                                                    onChange={(e) => updateItemField(idx, 'reference_purchase_unit', e.target.value)}
                                                    placeholder={row.unit || 'u.'}
                                                    className="w-full rounded-lg border-slate-200 text-xs"
                                                />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Costo compra ($)</span>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={row.reference_acquisition_cost}
                                                    onChange={(e) => updateItemField(idx, 'reference_acquisition_cost', e.target.value)}
                                                    placeholder="0.00"
                                                    className="w-full rounded-lg border-slate-200 text-xs font-mono"
                                                />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Vida útil (meses)</span>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={row.reference_useful_life_months}
                                                    onChange={(e) => updateItemField(idx, 'reference_useful_life_months', e.target.value)}
                                                    placeholder="ej. 36"
                                                    className="w-full rounded-lg border-slate-200 text-xs font-mono"
                                                />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Hs uso / mes</span>
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    min="0.1"
                                                    value={row.reference_monthly_hours}
                                                    onChange={(e) => updateItemField(idx, 'reference_monthly_hours', e.target.value)}
                                                    placeholder="ej. 20"
                                                    className="w-full rounded-lg border-slate-200 text-xs font-mono"
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Paso a paso y Tiempos */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Procedimiento paso a paso
                            </label>
                            <textarea
                                rows={3}
                                value={form.data.steps}
                                onChange={(e) => form.setData('steps', e.target.value)}
                                placeholder="1. Preparar la mezcla... 2. Aplicar... 3. Terminación..."
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Tiempos (fraguado, reposo, secado, ejecución)
                            </label>
                            <textarea
                                rows={3}
                                value={form.data.times}
                                onChange={(e) => form.setData('times', e.target.value)}
                                placeholder="ej. Reposo de mezcla 24 hs; secado entre manos 4 hs; fragüe inicial 48 hs"
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>
                    </div>

                    {/* Notas y Trabajos vinculados */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Notas y precauciones
                            </label>
                            <textarea
                                rows={2}
                                value={form.data.notes}
                                onChange={(e) => form.setData('notes', e.target.value)}
                                placeholder="ej. Proteger del sol directo y del viento fuerte, usar EPP"
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Vincular a trabajos del catálogo
                            </label>
                            <div className="max-h-28 overflow-y-auto p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-wrap gap-2">
                                {(works || []).length > 0 ? (
                                    works.map((w) => {
                                        const checked = (form.data.work_ids || []).map(Number).includes(Number(w.id));
                                        return (
                                            <label
                                                key={w.id}
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border cursor-pointer transition ${
                                                    checked
                                                        ? 'bg-slate-900 text-white border-slate-900'
                                                        : 'bg-white text-slate-700 border-slate-200'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleWorkId(w.id)}
                                                    className="sr-only"
                                                />
                                                <span>{w.name}</span>
                                            </label>
                                        );
                                    })
                                ) : (
                                    <span className="text-xs text-slate-400">Sin trabajos cargados aún.</span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="px-6 py-2.5 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 transition disabled:opacity-50 text-sm shadow-sm"
                        >
                            {editingId ? 'Guardar cambios' : '+ Guardar en mi recetario'}
                        </button>
                    </div>
                </form>

                {/* Buscador y filtros */}
                <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row justify-between gap-3 items-center">
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar por título, rubro, insumo, tiempo o trabajo..."
                        className="w-full sm:w-1/2 rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                    />

                    <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
                        {[
                            { key: 'all', label: `Todos (${formulas.length})` },
                            { key: 'formula', label: 'Fórmulas' },
                            { key: 'receta', label: 'Recetas' },
                            { key: 'procedimiento', label: 'Procedimientos' },
                        ].map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setTypeFilter(tab.key)}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                                    typeFilter === tab.key
                                        ? 'bg-slate-900 text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Listado */}
                <div className="space-y-4">
                    {filteredFormulas.length > 0 ? (
                        filteredFormulas.map((item) => (
                            <div key={item.id} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-3.5">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700">
                                            {typeLabels[item.type] || item.type}
                                        </span>
                                        {item.trade && (
                                            <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                                                {item.trade}
                                            </span>
                                        )}
                                        <h4 className="text-base font-extrabold text-slate-900">{item.title}</h4>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleEdit(item)}
                                            className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                                        >
                                            Editar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(item)}
                                            className="px-3 py-1 rounded-xl text-xs font-bold bg-red-50 text-red-600 hover:bg-red-100 transition"
                                        >
                                            Eliminar
                                        </button>
                                    </div>
                                </div>

                                {(item.works || []).length > 0 && (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                            Trabajos:
                                        </span>
                                        {item.works.map((w) => (
                                            <span
                                                key={w.id}
                                                className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700"
                                            >
                                                {w.name}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {(item.items || []).length > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5">
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                            Componentes / Insumos
                                        </p>
                                        <div className="divide-y divide-slate-200/60 text-sm">
                                            {item.items.map((comp) => (
                                                <div key={comp.id} className="py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                                    <div>
                                                        <span className="font-semibold text-slate-900">{comp.name}</span>
                                                        <span className="text-[11px] text-slate-500 ml-2">
                                                            ({resourceTypeLabels[comp.type] || comp.type})
                                                        </span>
                                                        {comp.detail && (
                                                            <p className="text-xs text-slate-500">{comp.detail}</p>
                                                        )}
                                                    </div>
                                                    <div className="font-mono text-xs font-bold text-slate-700 shrink-0">
                                                        {comp.quantity !== null && comp.quantity !== '' ? `${comp.quantity} ${comp.unit || ''}` : ''}
                                                        {comp.percentage !== null && comp.percentage !== '' ? ` · ${comp.percentage}%` : ''}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                    {item.steps && (
                                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                Paso a paso
                                            </p>
                                            <p className="text-slate-700 whitespace-pre-line">{item.steps}</p>
                                        </div>
                                    )}

                                    {item.times && (
                                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                Tiempos
                                            </p>
                                            <p className="text-slate-700 whitespace-pre-line">{item.times}</p>
                                        </div>
                                    )}
                                </div>

                                {item.notes && (
                                    <p className="text-xs text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3 py-2">
                                        {item.notes}
                                    </p>
                                )}
                            </div>
                        ))
                    ) : (
                        <div className="bg-white p-10 rounded-3xl border border-dashed border-slate-200 text-center text-sm text-slate-400">
                            Todavía no hay fórmulas, recetas o procedimientos cargados que coincidan con la búsqueda.
                        </div>
                    )}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}