import React, { useState } from 'react';
import axios from 'axios';

const CATEGORY_DEFAULTS = [
    'Albañilería',
    'Pintura',
    'Durlock / Seco',
    'Electricidad',
    'Plomería',
    'Bioconstrucción',
    'Herrería',
    'Techos',
];

const VARIABLE_OPTIONS = [
    { key: 'largo', label: 'Largo (m)' },
    { key: 'alto', label: 'Alto (m)' },
    { key: 'espesor', label: 'Espesor (m)' },
    { key: 'columnas', label: 'Columnas' },
    { key: 'vanos', label: 'Descontar vanos' },
];

const TYPE_OPTIONS = [
    { key: 'material', label: 'Materiales' },
    { key: 'labor', label: 'Mano de obra' },
    { key: 'asset', label: 'Herramientas / Equipos' },
    { key: 'service', label: 'Servicios' },
];

const JSON_EXAMPLE = `{
  "work": {
    "name": "Pared de ladrillo hueco con columnas y encadenado",
    "category": "Albañilería",
    "unit": "m2",
    "description": "Muro portante con refuerzos de hormigón armado"
  },
  "variables": [
    { "key": "largo", "label": "Largo (m)", "default": 4 },
    { "key": "alto", "label": "Alto (m)", "default": 2.6 },
    { "key": "columnas", "label": "Columnas", "default": 2 }
  ],
  "items": [
    { "name": "Ladrillo cerámico hueco 12x18x33", "type": "material", "use_unit": "unidad", "unit_value": 0, "conversion_factor": 1, "formula_expression": "largo * alto * 16 * 1.05" },
    { "name": "Oficial albañil", "type": "labor", "use_unit": "hora", "unit_value": 0, "conversion_factor": 1, "formula_expression": "largo * alto * 1.8" }
  ]
}`;

const emptyRow = () => ({
    name: '',
    type: 'material',
    use_unit: 'u',
    unit_value: 0,
    conversion_factor: 1,
    formula_expression: '1',
    notes: '',
    selected: true,
    existing_resource_id: null,
    resource_action: 'create',
});

export default function WorkAiImportModal({ open, onClose, onSuccess, categories = [] }) {
    const categoryOptions = Array.from(
        new Set([...CATEGORY_DEFAULTS, ...(categories || [])].filter(Boolean))
    );

    const [tab, setTab] = useState('form'); // 'form' | 'json'
    const [isCustomCategory, setIsCustomCategory] = useState(false);
    const [form, setForm] = useState({
        category: categoryOptions[0] || 'Albañilería',
        name: '',
        unit: 'm2',
        primary_material: '',
        quality_tier: 'estandar',
        variables: ['largo', 'alto', 'columnas'],
        include: ['material', 'labor', 'asset'],
        waste_percent: 5,
        notes: '',
    });
    const [jsonText, setJsonText] = useState(JSON_EXAMPLE);
    const [template, setTemplate] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    if (!open) return null;

    const handleClose = () => {
        setErrorMsg('');
        setTemplate(null);
        setIsCustomCategory(false);
        onClose?.();
    };

    const toggleArrayValue = (field, value) => {
        setForm((prev) => {
            const exists = prev[field].includes(value);
            const next = exists ? prev[field].filter((v) => v !== value) : [...prev[field], value];
            return { ...prev, [field]: next.length ? next : prev[field] };
        });
    };

    const handleGenerate = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setLoading(true);
        try {
            const payload = tab === 'json'
                ? { mode: 'json', json_template: jsonText }
                : { mode: 'form', ...form };

            const { data } = await axios.post('/works/import/generate', payload);
            setTemplate(data.template);
        } catch (err) {
            setErrorMsg(err?.response?.data?.message || 'No se pudo generar la plantilla.');
        } finally {
            setLoading(false);
        }
    };

    const handleItemChange = (index, key, value) => {
        setTemplate((prev) => {
            const items = [...prev.items];
            items[index] = { ...items[index], [key]: value };
            return { ...prev, items };
        });
    };

    const handleAddRow = () => {
        setTemplate((prev) => ({
            ...prev,
            items: [...(prev?.items || []), emptyRow()],
        }));
    };

    const handleRemoveRow = (index) => {
        setTemplate((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
        }));
    };

    const handleConfirm = async () => {
        if (!template) return;
        setErrorMsg('');
        setSaving(true);
        try {
            const selectedItems = (template.items || []).filter(
                (i) => i.selected !== false && String(i.name || '').trim() !== ''
            );
            if (!selectedItems.length) {
                setErrorMsg('Completá y seleccioná al menos un ítem para guardar el trabajo.');
                setSaving(false);
                return;
            }

            const { data } = await axios.post('/works/import/confirm', {
                work: template.work,
                variables: template.variables,
                items: selectedItems,
            });
            onSuccess?.(data);
            handleClose();
        } catch (err) {
            setErrorMsg(err?.response?.data?.message || 'No se pudo guardar el trabajo.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
                <div className="flex items-center justify-between border-b pb-3">
                    <div>
                        <h2 className="text-lg font-semibold">Crear Trabajo con IA (Plantilla base)</h2>
                        <p className="text-sm text-gray-500">
                            Generá insumos, horas y herramientas sin cargar todo a mano.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        className="rounded px-2 py-1 text-sm text-gray-600 hover:bg-gray-100"
                    >
                        Cerrar
                    </button>
                </div>

                {errorMsg && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        {errorMsg}
                    </div>
                )}

                {!template ? (
                    <form onSubmit={handleGenerate} className="mt-4 space-y-4">
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setTab('form')}
                                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                                    tab === 'form' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700'
                                }`}
                            >
                                Formulario guiado
                            </button>
                            <button
                                type="button"
                                onClick={() => setTab('json')}
                                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                                    tab === 'json' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700'
                                }`}
                            >
                                Pegar JSON
                            </button>
                        </div>

                        {tab === 'form' ? (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Rubro</label>
                                    <select
                                        value={isCustomCategory ? '__custom__' : form.category}
                                        onChange={(e) => {
                                            if (e.target.value === '__custom__') {
                                                setIsCustomCategory(true);
                                                setForm({ ...form, category: '' });
                                            } else {
                                                setIsCustomCategory(false);
                                                setForm({ ...form, category: e.target.value });
                                            }
                                        }}
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    >
                                        {categoryOptions.map((cat) => (
                                            <option key={cat} value={cat}>{cat}</option>
                                        ))}
                                        <option value="__custom__">+ Otro rubro...</option>
                                    </select>
                                    {isCustomCategory && (
                                        <input
                                            type="text"
                                            required
                                            value={form.category}
                                            onChange={(e) => setForm({ ...form, category: e.target.value })}
                                            placeholder="Escribí el nuevo rubro"
                                            className="mt-2 w-full rounded-lg border-gray-300 text-sm"
                                        />
                                    )}
                                </div>
                                <div className="md:col-span-2">
                                    <label className="block text-xs font-medium text-gray-700">Nombre del trabajo</label>
                                    <input
                                        required
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        placeholder="Ej. Pared de ladrillo hueco con columnas y encadenado"
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Unidad principal</label>
                                    <select
                                        value={form.unit}
                                        onChange={(e) => setForm({ ...form, unit: e.target.value })}
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    >
                                        <option value="m2">m²</option>
                                        <option value="ml">ml</option>
                                        <option value="m3">m³</option>
                                        <option value="unidad">unidad</option>
                                        <option value="global">global</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Material principal</label>
                                    <input
                                        value={form.primary_material}
                                        onChange={(e) => setForm({ ...form, primary_material: e.target.value })}
                                        placeholder="Ej. Ladrillo hueco 12x18x33"
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Desperdicio</label>
                                    <select
                                        value={form.waste_percent}
                                        onChange={(e) => setForm({ ...form, waste_percent: Number(e.target.value) })}
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    >
                                        <option value={0}>0% (sin desperdicio)</option>
                                        <option value={5}>5% (bajo)</option>
                                        <option value={10}>10% (estándar)</option>
                                        <option value={15}>15% (alto)</option>
                                    </select>
                                </div>

                                <div className="md:col-span-3">
                                    <label className="block text-xs font-medium text-gray-700">Variables para fórmulas</label>
                                    <div className="mt-1 flex flex-wrap gap-2">
                                        {VARIABLE_OPTIONS.map((v) => (
                                            <button
                                                type="button"
                                                key={v.key}
                                                onClick={() => toggleArrayValue('variables', v.key)}
                                                className={`rounded-full border px-3 py-1 text-xs ${
                                                    form.variables.includes(v.key)
                                                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                                                        : 'border-gray-300 text-gray-600'
                                                }`}
                                            >
                                                {v.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="md:col-span-3">
                                    <label className="block text-xs font-medium text-gray-700">Incluir en la receta</label>
                                    <div className="mt-1 flex flex-wrap gap-2">
                                        {TYPE_OPTIONS.map((t) => (
                                            <button
                                                type="button"
                                                key={t.key}
                                                onClick={() => toggleArrayValue('include', t.key)}
                                                className={`rounded-full border px-3 py-1 text-xs ${
                                                    form.include.includes(t.key)
                                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                                                        : 'border-gray-300 text-gray-600'
                                                }`}
                                            >
                                                {t.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="md:col-span-3">
                                    <label className="block text-xs font-medium text-gray-700">Observaciones (opcional)</label>
                                    <textarea
                                        rows={2}
                                        value={form.notes}
                                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                        placeholder="Ej. Incluye encadenado superior, sin revoque"
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    />
                                </div>
                            </div>
                        ) : (
                            <div>
                                <div className="mb-1 flex items-center justify-between">
                                    <label className="text-xs font-medium text-gray-700">JSON de plantilla</label>
                                    <button
                                        type="button"
                                        onClick={() => navigator.clipboard?.writeText(JSON_EXAMPLE)}
                                        className="text-xs text-indigo-600 hover:underline"
                                    >
                                        Copiar ejemplo
                                    </button>
                                </div>
                                <textarea
                                    rows={12}
                                    value={jsonText}
                                    onChange={(e) => setJsonText(e.target.value)}
                                    className="w-full rounded-lg border-gray-300 font-mono text-xs"
                                />
                            </div>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={handleClose}
                                disabled={loading}
                                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                            >
                                {loading ? 'Generando...' : 'Generar vista previa'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="mt-4 space-y-4">
                        <div className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 md:grid-cols-3">
                            <input
                                value={template.work.name}
                                onChange={(e) => setTemplate({ ...template, work: { ...template.work, name: e.target.value } })}
                                className="rounded border-gray-300 text-sm"
                            />
                            <input
                                value={template.work.category}
                                onChange={(e) => setTemplate({ ...template, work: { ...template.work, category: e.target.value } })}
                                className="rounded border-gray-300 text-sm"
                            />
                            <input
                                value={template.work.unit}
                                onChange={(e) => setTemplate({ ...template, work: { ...template.work, unit: e.target.value } })}
                                className="rounded border-gray-300 text-sm"
                            />
                        </div>

                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-gray-600">
                                Ítems de la plantilla ({template.items.length})
                            </span>
                            <button
                                type="button"
                                onClick={handleAddRow}
                                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                                + Agregar renglón
                            </button>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b text-xs text-gray-500">
                                        <th className="py-2">Sel.</th>
                                        <th className="py-2">Insumo / Recurso</th>
                                        <th className="py-2">Tipo</th>
                                        <th className="py-2">Unidad</th>
                                        <th className="py-2">Fórmula</th>
                                        <th className="py-2">Catálogo</th>
                                        <th className="py-2 text-right">Quitar</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {template.items.map((item, idx) => (
                                        <tr key={idx} className="border-b">
                                            <td className="py-2">
                                                <input
                                                    type="checkbox"
                                                    checked={item.selected !== false}
                                                    onChange={(e) => handleItemChange(idx, 'selected', e.target.checked)}
                                                />
                                            </td>
                                            <td className="py-2 pr-2">
                                                <input
                                                    value={item.name}
                                                    onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                                                    placeholder="Nombre del insumo"
                                                    className="w-full rounded border-gray-300 text-xs"
                                                />
                                            </td>
                                            <td className="py-2 pr-2">
                                                <select
                                                    value={item.type}
                                                    onChange={(e) => handleItemChange(idx, 'type', e.target.value)}
                                                    className="rounded border-gray-300 text-xs"
                                                >
                                                    <option value="material">Material</option>
                                                    <option value="labor">Mano de obra</option>
                                                    <option value="asset">Herramienta / Equipo</option>
                                                    <option value="service">Servicio</option>
                                                    <option value="extra">Extra</option>
                                                </select>
                                            </td>
                                            <td className="py-2 pr-2">
                                                <input
                                                    value={item.use_unit}
                                                    onChange={(e) => handleItemChange(idx, 'use_unit', e.target.value)}
                                                    className="w-20 rounded border-gray-300 text-xs"
                                                />
                                            </td>
                                            <td className="py-2 pr-2">
                                                <input
                                                    value={item.formula_expression}
                                                    onChange={(e) => handleItemChange(idx, 'formula_expression', e.target.value)}
                                                    className="w-full rounded border-gray-300 font-mono text-xs"
                                                />
                                            </td>
                                            <td className="py-2 text-xs">
                                                {item.existing_resource_id ? (
                                                    <select
                                                        value={item.resource_action}
                                                        onChange={(e) => handleItemChange(idx, 'resource_action', e.target.value)}
                                                        className="rounded border-gray-300 text-xs"
                                                    >
                                                        <option value="reuse">Reusar existente</option>
                                                        <option value="clone">Crear copia</option>
                                                    </select>
                                                ) : (
                                                    <span className="text-emerald-700">Nuevo</span>
                                                )}
                                            </td>
                                            <td className="py-2 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveRow(idx)}
                                                    className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                                                    title="Quitar renglón"
                                                >
                                                    ×
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setTemplate(null)}
                                className="rounded-lg border px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                            >
                                Volver al formulario
                            </button>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleClose}
                                    disabled={saving}
                                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleConfirm}
                                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                    {saving ? 'Guardando...' : 'Confirmar y crear Trabajo'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
