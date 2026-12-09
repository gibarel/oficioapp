import React, { useState, useMemo } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage } from '@inertiajs/react';

export default function Index({ auth, formulas = [], works = [] }) {
    const { flash } = usePage().props;

    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');
    const [editingId, setEditingId] = useState(null);

    const form = useForm({
        title: '',
        type: 'formula',
        trade: '',
        work_id: '',
        ingredients_or_materials: '',
        steps: '',
        notes: '',
    });

    const typeLabels = {
        formula: 'Fórmula',
        receta: 'Receta',
        procedimiento: 'Procedimiento',
    };

    const filteredFormulas = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return (formulas || []).filter((item) => {
            const matchesType = typeFilter === 'all' || item.type === typeFilter;
            if (!matchesType) return false;
            if (!q) return true;

            const haystack = [
                item.title,
                item.trade,
                typeLabels[item.type],
                item.ingredients_or_materials,
                item.steps,
                item.notes,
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
        form.setData('type', 'formula');
    };

    const handleEdit = (item) => {
        setEditingId(item.id);
        form.setData({
            title: item.title || '',
            type: item.type || 'formula',
            trade: item.trade || '',
            work_id: item.work_id || '',
            ingredients_or_materials: item.ingredients_or_materials || '',
            steps: item.steps || '',
            notes: item.notes || '',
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
                            Dosificaciones, mezclas y protocolos técnicos disponibles para consulta rápida y para el asistente IA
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

                {/* Formulario de alta / edición */}
                <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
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
                                placeholder="ej. Pintura a la cal con pigmento ocre"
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Proporciones, ingredientes o materiales
                            </label>
                            <textarea
                                rows={3}
                                value={form.data.ingredients_or_materials}
                                onChange={(e) => form.setData('ingredients_or_materials', e.target.value)}
                                placeholder="ej. 1 parte cal aérea apagada, 2 partes agua, hasta 8% pigmento mineral..."
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Procedimiento paso a paso
                            </label>
                            <textarea
                                rows={3}
                                value={form.data.steps}
                                onChange={(e) => form.setData('steps', e.target.value)}
                                placeholder="1. Hidratar y mezclar... 2. Tamizar... 3. Aplicar en capas finas..."
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                        <div className="sm:col-span-8">
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Notas, tiempos o precauciones
                            </label>
                            <input
                                type="text"
                                value={form.data.notes}
                                onChange={(e) => form.setData('notes', e.target.value)}
                                placeholder="ej. Evitar sol directo al aplicar, usar guantes y protección ocular"
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                            />
                        </div>

                        <div className="sm:col-span-4">
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Trabajo vinculado (opcional)
                            </label>
                            <select
                                value={form.data.work_id}
                                onChange={(e) => form.setData('work_id', e.target.value)}
                                className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm bg-slate-50"
                            >
                                <option value="">— Sin vincular —</option>
                                {(works || []).map((w) => (
                                    <option key={w.id} value={w.id}>{w.name}</option>
                                ))}
                            </select>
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
                        placeholder="Buscar por título, rubro, proporción o paso..."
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
                            <div key={item.id} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-3">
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

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                    {item.ingredients_or_materials && (
                                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                Proporciones / Ingredientes / Materiales
                                            </p>
                                            <p className="text-slate-700 whitespace-pre-line">{item.ingredients_or_materials}</p>
                                        </div>
                                    )}

                                    {item.steps && (
                                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                Paso a paso
                                            </p>
                                            <p className="text-slate-700 whitespace-pre-line">{item.steps}</p>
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