import React, { useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';

export default function PriceListImportModal({ open, onClose }) {
    const [tab, setTab] = useState('spreadsheet'); // spreadsheet | pdf | web_search
    const [file, setFile] = useState(null);
    const [query, setQuery] = useState('');
    const [loadingExtract, setLoadingExtract] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [items, setItems] = useState([]);
    const [sources, setSources] = useState([]);

    if (!open) return null;

    const handleExtract = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setLoadingExtract(true);

        try {
            const formData = new FormData();
            formData.append('source_type', tab);

            if (tab === 'web_search') {
                formData.append('query', query);
            } else if (file) {
                formData.append('file', file);
            }

            const { data } = await axios.post(route('resources.import.extract'), formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            setItems(data.items || []);
            setSources(data.sources || []);
        } catch (err) {
            setErrorMsg(
                err?.response?.data?.message ||
                'No se pudieron extraer los precios. Verificá el archivo o la búsqueda.'
            );
        } finally {
            setLoadingExtract(false);
        }
    };

    const updateItem = (idx, field, value) => {
        setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
    };

    const selectedItems = items.filter((i) => i.selected);

    const handleConfirmImport = async () => {
        if (selectedItems.length === 0) return;
        setSaving(true);
        setErrorMsg('');

        try {
            await axios.post(route('resources.import.confirm'), {
                items: selectedItems,
            });

            setItems([]);
            setSources([]);
            setFile(null);
            setQuery('');
            onClose();
            router.reload({ only: ['resources'] });
        } catch (err) {
            setErrorMsg(
                err?.response?.data?.message || 'Error al guardar los insumos en la base de datos.'
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-xl border border-slate-100 space-y-5 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                        <h3 className="text-lg font-extrabold text-slate-900">
                            Importar lista de precios con IA
                        </h3>
                        <p className="text-xs text-slate-500">
                            Cargá Excel/CSV, PDF o pedile a Gemini que busque precios en la web y revisá antes de guardar
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200"
                    >
                        Cerrar
                    </button>
                </div>

                {/* Pestañas de origen */}
                <div className="flex flex-wrap gap-2">
                    {[
                        { id: 'spreadsheet', label: '📊 Excel / CSV' },
                        { id: 'pdf', label: '📄 PDF' },
                        { id: 'web_search', label: '🌐 Buscar en la web' },
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                                setTab(t.id);
                                setErrorMsg('');
                            }}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                                tab === t.id
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <form onSubmit={handleExtract} className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/70">
                    {tab === 'spreadsheet' && (
                        <div>
                            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                                Archivo Excel (.xlsx, .xls) o CSV
                            </label>
                            <input
                                type="file"
                                accept=".xlsx,.xls,.csv,.txt"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                required
                                className="block w-full text-xs text-slate-700"
                            />
                        </div>
                    )}

                    {tab === 'pdf' && (
                        <div>
                            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                                Lista de precios o catálogo en PDF
                            </label>
                            <input
                                type="file"
                                accept="application/pdf,.pdf"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                required
                                className="block w-full text-xs text-slate-700"
                            />
                        </div>
                    )}

                    {tab === 'web_search' && (
                        <div>
                            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                                ¿Qué insumos, materiales o herramientas querés cotizar en la web?
                            </label>
                            <textarea
                                rows={2}
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="ej. cemento portland 50kg, cable unipolar 2.5mm x 100m, taladro percutor 750w"
                                required
                                className="w-full rounded-xl border-slate-200 text-sm"
                            />
                        </div>
                    )}

                    {errorMsg && (
                        <p className="text-xs font-semibold text-red-600">{errorMsg}</p>
                    )}

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={loadingExtract}
                            className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50"
                        >
                            {loadingExtract ? 'Analizando con Gemini...' : 'Extraer ítems para revisar'}
                        </button>
                    </div>
                </form>

                {/* Fuentes web si hubo búsqueda */}
                {sources.length > 0 && (
                    <div className="p-3 rounded-2xl bg-indigo-50/60 border border-indigo-100 text-xs space-y-1">
                        <p className="font-bold text-indigo-900">Fuentes web consultadas:</p>
                        <ul className="list-disc list-inside text-indigo-800 space-y-0.5">
                            {sources.map((src, i) => (
                                <li key={i} className="truncate">
                                    <a href={src.url} target="_blank" rel="noopener noreferrer" className="underline">
                                        {src.title || src.url}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* Tabla editable previa a guardar */}
                {items.length > 0 && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                Revisión previa ({selectedItems.length} seleccionados de {items.length})
                            </h4>
                        </div>

                        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                                    <tr>
                                        <th className="p-2.5">Sel.</th>
                                        <th className="p-2.5">Nombre</th>
                                        <th className="p-2.5">Tipo</th>
                                        <th className="p-2.5">Unidad</th>
                                        <th className="p-2.5">Precio</th>
                                        <th className="p-2.5">Acción</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {items.map((row, idx) => (
                                        <tr key={idx} className={!row.selected ? 'opacity-50' : ''}>
                                            <td className="p-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(row.selected)}
                                                    onChange={(e) => updateItem(idx, 'selected', e.target.checked)}
                                                />
                                            </td>
                                            <td className="p-2.5">
                                                <input
                                                    type="text"
                                                    value={row.name}
                                                    onChange={(e) => updateItem(idx, 'name', e.target.value)}
                                                    className="w-full rounded-lg border-slate-200 text-xs py-1"
                                                />
                                                {row.existing_resource_id && (
                                                    <span className="text-[10px] text-amber-700 block mt-0.5">
                                                        {row.existing_is_own
                                                            ? `Coincide con tu insumo ($${row.existing_price ?? '—'})`
                                                            : `Coincide con insumo global ($${row.existing_price ?? '—'}) — se guardará como propio`}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-2.5">
                                                <select
                                                    value={row.type}
                                                    onChange={(e) => updateItem(idx, 'type', e.target.value)}
                                                    className="rounded-lg border-slate-200 text-xs py-1"
                                                >
                                                    <option value="material">Material</option>
                                                    <option value="labor">Mano de obra</option>
                                                    <option value="asset">Herramienta / Equipo</option>
                                                    <option value="service">Servicio</option>
                                                    <option value="extra">Extra</option>
                                                </select>
                                            </td>
                                            <td className="p-2.5">
                                                <input
                                                    type="text"
                                                    value={row.use_unit ?? ''}
                                                    onChange={(e) => updateItem(idx, 'use_unit', e.target.value)}
                                                    className="w-20 rounded-lg border-slate-200 text-xs py-1"
                                                />
                                            </td>
                                            <td className="p-2.5">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={row.unit_value ?? ''}
                                                    onChange={(e) => updateItem(idx, 'unit_value', e.target.value)}
                                                    className="w-28 rounded-lg border-slate-200 text-xs py-1 font-mono"
                                                />
                                            </td>
                                            <td className="p-2.5">
                                                <select
                                                    value={row.existing_is_own ? (row.action || 'update') : 'create'}
                                                    onChange={(e) => updateItem(idx, 'action', e.target.value)}
                                                    className="rounded-lg border-slate-200 text-xs py-1"
                                                >
                                                    <option value="create">Crear nuevo</option>
                                                    {row.existing_resource_id && row.existing_is_own && (
                                                        <option value="update">Actualizar existente</option>
                                                    )}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                disabled={saving || selectedItems.length === 0}
                                onClick={handleConfirmImport}
                                className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                            >
                                {saving
                                    ? 'Guardando en Insumos...'
                                    : `Importar ${selectedItems.length} ítem(s) a Insumos`}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
