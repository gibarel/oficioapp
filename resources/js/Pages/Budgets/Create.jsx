import React, { useState, useMemo, useRef, useEffect } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import { useTranslation } from '@/Hooks/useTranslation';

export default function Create({ auth, works = [], clients = [], resources = [] }) {
    const { t, locale } = useTranslation();
    const { data, setData, post, processing, errors } = useForm({
        client_id: '',
        client_name: '',
        client_phone: '',
        client_address: '',
        currency: 'ARS',
        execution_conditions: 'Presupuesto válido por 15 días. Pago 50% anticipo y 50% contra entrega.',
        items: [],
    });

    const [customConcept, setCustomConcept] = useState('');
    const [customPrice, setCustomPrice] = useState('');
    const [customUnit, setCustomUnit] = useState('u.');

    const [workQuery, setWorkQuery] = useState('');
    const [workDropdownOpen, setWorkDropdownOpen] = useState(false);

    const [resourceQuery, setResourceQuery] = useState('');
    const [resourceDropdownOpen, setResourceDropdownOpen] = useState(false);

    const workBoxRef = useRef(null);
    const resourceBoxRef = useRef(null);

    const dateLocaleMap = { es: 'es-AR', pt: 'pt-BR', en: 'en-US' };
    const currentDateLocale = dateLocaleMap[locale] || 'es-AR';

    const typeLabels = {
        material: 'Material',
        labor: 'Mano de Obra',
        asset: 'Herramienta / Equipo',
        tool: 'Herramienta / Equipo',
        service: 'Servicio',
        extra: 'Extra',
    };

    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (workBoxRef.current && !workBoxRef.current.contains(event.target)) {
                setWorkDropdownOpen(false);
            }
            if (resourceBoxRef.current && !resourceBoxRef.current.contains(event.target)) {
                setResourceDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const computeWorkUnitPrice = (work, excludedIds = []) => {
        if (!work) return 0;
        if (work.calculation_method === 'simple' || !Array.isArray(work.resources) || work.resources.length === 0) {
            return Number(work.unit_price) || Number(work.base_price) || 0;
        }

        const excludedSet = new Set((excludedIds || []).map(Number));
        let direct = 0;
        let indirect = 0;

        for (const res of work.resources) {
            const pivot = res.pivot || {};
            if (pivot.is_client_provided || excludedSet.has(Number(res.id))) {
                continue;
            }
            let unitVal = Number(pivot.custom_unit_value ?? res.unit_value ?? 0);
            if (res.type === 'asset' && Number(res.hourly_depreciation_rate) > 0) {
                unitVal = Number(res.hourly_depreciation_rate);
            }
            const allocType = pivot.allocation_type || 'direct';
            if (allocType === 'percentage_share') {
                indirect += (Number(pivot.allocation_value || 0) / 100) * unitVal;
            } else if (allocType === 'fixed_estimate') {
                indirect += Number(pivot.allocation_value || 0);
            } else {
                direct += Number(pivot.quantity || 0) * unitVal;
            }
        }

        const subtotal = direct + indirect;
        const withContingency = subtotal + subtotal * (Number(work.contingency_percentage || 0) / 100);
        const finalUnit = withContingency + withContingency * (Number(work.profit_margin_percentage || 0) / 100);

        return Number(finalUnit.toFixed(2));
    };

    const filteredWorks = useMemo(() => {
        const q = workQuery.trim().toLowerCase();
        if (!q) return works || [];
        return (works || []).filter((w) => {
            const nameMatch = (w.name || '').toLowerCase().includes(q);
            const unitMatch = (w.reference_unit || '').toLowerCase().includes(q);
            return nameMatch || unitMatch;
        });
    }, [works, workQuery]);

    const filteredResources = useMemo(() => {
        const q = resourceQuery.trim().toLowerCase();
        if (!q) return resources || [];
        return (resources || []).filter((r) => {
            const nameMatch = (r.name || '').toLowerCase().includes(q);
            const typeMatch = (typeLabels[r.type] || r.type || '').toLowerCase().includes(q);
            const unitMatch = (r.unit || '').toLowerCase().includes(q);
            return nameMatch || typeMatch || unitMatch;
        });
    }, [resources, resourceQuery]);

    const handleSelectClient = (e) => {
        const selectedId = e.target.value;
        if (!selectedId) {
            setData('client_id', '');
            return;
        }

        const found = (clients || []).find((c) => String(c.id) === String(selectedId));
        if (found) {
            setData((prev) => ({
                ...prev,
                client_id: found.id,
                client_name: found.business_name
                    ? `${found.name} (${found.business_name})`
                    : found.name,
                client_phone: found.phone || '',
                client_address: found.address || '',
            }));
        }
    };

    const handleAddWork = (work) => {
        if (!work) return;

        if (data.items.some((item) => Number(item.work_id) === Number(work.id))) {
            setWorkDropdownOpen(false);
            setWorkQuery('');
            return;
        }

        const unitPrice = computeWorkUnitPrice(work, []);

        const newItem = {
            work_id: work.id,
            resource_id: null,
            resource_type: null,
            description: work.name,
            calculation_method: work.calculation_method,
            excluded_resource_ids: [],
            quantity: 1,
            unit: work.reference_unit || 'u.',
            unit_price: unitPrice,
            total_price: Number((1 * unitPrice).toFixed(2)),
        };

        setData('items', [...data.items, newItem]);
        setWorkQuery('');
        setWorkDropdownOpen(false);
    };

    const handleAddResource = (res) => {
        if (!res) return;

        const unitPrice = Number(res.unit_value ?? res.hourly_depreciation_rate ?? 0);

        const newItem = {
            work_id: null,
            resource_id: res.id,
            resource_type: res.type || 'extra',
            description: res.name,
            calculation_method: 'simple',
            excluded_resource_ids: [],
            quantity: 1,
            unit: res.unit || res.reference_unit || 'u.',
            unit_price: Number(unitPrice.toFixed(2)),
            total_price: Number(unitPrice.toFixed(2)),
        };

        setData('items', [...data.items, newItem]);
        setResourceQuery('');
        setResourceDropdownOpen(false);
    };

    const handleAddCustomItem = (e) => {
        e.preventDefault();
        const desc = customConcept.trim();
        const price = parseFloat(customPrice);
        if (!desc || Number.isNaN(price) || price < 0) return;

        const newItem = {
            work_id: null,
            resource_id: null,
            resource_type: null,
            description: desc,
            calculation_method: 'simple',
            excluded_resource_ids: [],
            quantity: 1,
            unit: customUnit || 'u.',
            unit_price: Number(price.toFixed(2)),
            total_price: Number(price.toFixed(2)),
        };

        setData('items', [...data.items, newItem]);
        setCustomConcept('');
        setCustomPrice('');
    };

    const handleToggleMaterial = (itemIndex, resourceId) => {
        const updatedItems = [...data.items];
        const currentItem = { ...updatedItems[itemIndex] };
        const currentExcluded = new Set((currentItem.excluded_resource_ids || []).map(Number));
        const resIdNum = Number(resourceId);

        if (currentExcluded.has(resIdNum)) {
            currentExcluded.delete(resIdNum);
        } else {
            currentExcluded.add(resIdNum);
        }

        const excludedArr = Array.from(currentExcluded);
        currentItem.excluded_resource_ids = excludedArr;

        const work = (works || []).find((w) => Number(w.id) === Number(currentItem.work_id));
        const newUnitPrice = computeWorkUnitPrice(work, excludedArr);
        currentItem.unit_price = newUnitPrice;
        currentItem.total_price = Number(((Number(currentItem.quantity) || 0) * newUnitPrice).toFixed(2));

        updatedItems[itemIndex] = currentItem;
        setData('items', updatedItems);
    };

    const handleQuantityChange = (index, value) => {
        const updatedItems = [...data.items];
        const qty = parseFloat(value) || 0;
        updatedItems[index].quantity = qty;
        updatedItems[index].total_price = Number((qty * (Number(updatedItems[index].unit_price) || 0)).toFixed(2));
        setData('items', updatedItems);
    };

    const handleRemoveItem = (index) => {
        const updatedItems = data.items.filter((_, i) => i !== index);
        setData('items', updatedItems);
    };

    const calculatedSubtotal = data.items.reduce(
        (sum, item) => sum + (Number(item.total_price) || 0),
        0
    );

    const handleSubmit = (e) => {
        e.preventDefault();
        post(route('budgets.store'));
    };

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={<h2 className="font-semibold text-xl text-slate-800 leading-tight">{t('budgets.createTitle')}</h2>}
        >
            <Head title={t('budgets.createTitle')} />

            <div className="py-8 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Datos del Cliente */}
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
                        <h3 className="text-base font-bold text-slate-800">{t('budgets.clientData')}</h3>

                        {Array.isArray(clients) && clients.length > 0 && (
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    Seleccionar cliente guardado
                                </label>
                                <select
                                    value={data.client_id || ''}
                                    onChange={handleSelectClient}
                                    className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm bg-slate-50 font-medium text-slate-700"
                                >
                                    <option value="">— Cargar manualmente o elegir cliente —</option>
                                    {clients.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}{c.business_name ? ` (${c.business_name})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    {t('budgets.clientName')}
                                </label>
                                <input
                                    type="text"
                                    value={data.client_name}
                                    onChange={(e) => setData('client_name', e.target.value)}
                                    className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                                    placeholder="ej. Juan Pérez"
                                    required
                                />
                                {errors.client_name && <p className="text-xs text-red-500 mt-1">{errors.client_name}</p>}
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    {t('budgets.clientPhone')}
                                </label>
                                <input
                                    type="text"
                                    value={data.client_phone}
                                    onChange={(e) => setData('client_phone', e.target.value)}
                                    className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                                    placeholder="ej. 11 3426 4951"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    {t('budgets.clientAddress')}
                                </label>
                                <input
                                    type="text"
                                    value={data.client_address}
                                    onChange={(e) => setData('client_address', e.target.value)}
                                    className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm"
                                    placeholder="ej. Av. Corrientes 1234"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Ítems a Presupuestar */}
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
                        <div className="space-y-3">
                            <h3 className="text-base font-bold text-slate-800">{t('budgets.itemsToBudget')}</h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {/* Buscador de Trabajos del Catálogo */}
                                <div ref={workBoxRef} className="relative min-w-0">
                                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                        Trabajo del catálogo
                                    </label>
                                    <input
                                        type="text"
                                        value={workQuery}
                                        onFocus={() => setWorkDropdownOpen(true)}
                                        onChange={(e) => {
                                            setWorkQuery(e.target.value);
                                            setWorkDropdownOpen(true);
                                        }}
                                        placeholder="Buscar y seleccionar trabajo..."
                                        className="w-full rounded-xl border-slate-200 focus:border-slate-900 focus:ring-slate-900 text-sm py-2 px-3 bg-slate-50 font-medium text-slate-800"
                                    />

                                    {workDropdownOpen && (
                                        <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-2xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                                            {filteredWorks.length > 0 ? (
                                                filteredWorks.map((w) => {
                                                    const price = Number(w.unit_price || w.base_price || 0);
                                                    return (
                                                        <button
                                                            key={w.id}
                                                            type="button"
                                                            onClick={() => handleAddWork(w)}
                                                            className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition flex items-center justify-between gap-2 text-sm"
                                                        >
                                                            <span className="font-semibold text-slate-800 truncate">
                                                                {w.name}
                                                            </span>
                                                            <span className="font-mono text-xs font-bold text-slate-600 shrink-0">
                                                                ${price.toLocaleString(currentDateLocale, { minimumFractionDigits: 2 })} / {w.reference_unit || 'u.'}
                                                            </span>
                                                        </button>
                                                    );
                                                })
                                            ) : (
                                                <div className="px-3.5 py-3 text-xs text-slate-400">
                                                    No hay trabajos que coincidan con "{workQuery}".
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Buscador de Todos los Insumos / Recursos */}
                                <div ref={resourceBoxRef} className="relative min-w-0">
                                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                        Insumos, materiales, mano de obra y extras
                                    </label>
                                    <input
                                        type="text"
                                        value={resourceQuery}
                                        onFocus={() => setResourceDropdownOpen(true)}
                                        onChange={(e) => {
                                            setResourceQuery(e.target.value);
                                            setResourceDropdownOpen(true);
                                        }}
                                        placeholder="Buscar insumo o recurso..."
                                        className="w-full rounded-xl border-slate-200 focus:border-indigo-600 focus:ring-indigo-600 text-sm py-2 px-3 bg-indigo-50/50 font-medium text-indigo-950"
                                    />

                                    {resourceDropdownOpen && (
                                        <div className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-2xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                                            {filteredResources.length > 0 ? (
                                                filteredResources.map((r) => {
                                                    const price = Number(r.unit_value ?? r.hourly_depreciation_rate ?? 0);
                                                    const tipoLabel = typeLabels[r.type] || r.type || 'Insumo';
                                                    return (
                                                        <button
                                                            key={r.id}
                                                            type="button"
                                                            onClick={() => handleAddResource(r)}
                                                            className="w-full px-3.5 py-2.5 text-left hover:bg-indigo-50/40 transition flex items-center justify-between gap-2 text-sm"
                                                        >
                                                            <div className="min-w-0">
                                                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mr-1.5">
                                                                    {tipoLabel}
                                                                </span>
                                                                <span className="font-semibold text-slate-800 truncate">
                                                                    {r.name}
                                                                </span>
                                                            </div>
                                                            <span className="font-mono text-xs font-bold text-slate-700 shrink-0">
                                                                ${price.toLocaleString(currentDateLocale, { minimumFractionDigits: 2 })} / {r.unit || 'u.'}
                                                            </span>
                                                        </button>
                                                    );
                                                })
                                            ) : (
                                                <div className="px-3.5 py-3 text-xs text-slate-400">
                                                    No hay insumos que coincidan con "{resourceQuery}".
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Agregar otro ítem manual */}
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input
                                type="text"
                                value={customConcept}
                                onChange={(e) => setCustomConcept(e.target.value)}
                                placeholder="Otro ítem (ej. Flete, limpieza final...)"
                                className="sm:col-span-6 rounded-xl border-slate-200 text-sm bg-white py-1.5"
                            />
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={customPrice}
                                onChange={(e) => setCustomPrice(e.target.value)}
                                placeholder="Precio ($)"
                                className="sm:col-span-3 rounded-xl border-slate-200 text-sm font-mono bg-white py-1.5"
                            />
                            <input
                                type="text"
                                value={customUnit}
                                onChange={(e) => setCustomUnit(e.target.value)}
                                placeholder="Unid."
                                className="sm:col-span-1 rounded-xl border-slate-200 text-sm bg-white py-1.5 text-center"
                            />
                            <button
                                type="button"
                                onClick={handleAddCustomItem}
                                className="sm:col-span-2 px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition"
                            >
                                + Agregar
                            </button>
                        </div>

                        {data.items.length > 0 ? (
                            <div className="space-y-4">
                                {data.items.map((item, index) => {
                                    const linkedWork = item.work_id
                                        ? (works || []).find((w) => Number(w.id) === Number(item.work_id))
                                        : null;
                                    const materials = (linkedWork?.resources || []).filter(
                                        (r) => r.type === 'material' && !r.pivot?.is_client_provided
                                    );
                                    const excludedSet = new Set((item.excluded_resource_ids || []).map(Number));

                                    return (
                                        <div key={index} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/40 space-y-3">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className="font-semibold text-slate-900 text-sm">{item.description}</p>
                                                        {item.resource_type && (
                                                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                                                {typeLabels[item.resource_type] || item.resource_type}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                                                        Unitario: ${Number(item.unit_price || 0).toLocaleString(currentDateLocale, { minimumFractionDigits: 2 })} · Subtotal: ${Number(item.total_price || 0).toLocaleString(currentDateLocale, { minimumFractionDigits: 2 })}
                                                    </p>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0.01"
                                                        value={item.quantity}
                                                        onChange={(e) => handleQuantityChange(index, e.target.value)}
                                                        className="w-20 rounded-xl border-slate-200 text-center text-sm py-1 bg-white"
                                                    />
                                                    <span className="text-xs font-bold text-slate-500 uppercase">{item.unit}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveItem(index)}
                                                        className="text-xs font-semibold text-red-500 hover:text-red-700 ml-2"
                                                    >
                                                        {t('common.remove')}
                                                    </button>
                                                </div>
                                            </div>

                                            {materials.length > 0 && (
                                                <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                                                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                                        Materiales del trabajo (destildá para valor $0 / compra el cliente):
                                                    </p>
                                                    <div className="flex flex-wrap gap-2">
                                                        {materials.map((mat) => {
                                                            const isIncluded = !excludedSet.has(Number(mat.id));
                                                            return (
                                                                <label
                                                                    key={mat.id}
                                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs border cursor-pointer transition ${
                                                                        isIncluded
                                                                            ? 'bg-white border-slate-200 text-slate-800'
                                                                            : 'bg-amber-50 border-amber-200 text-amber-800'
                                                                    }`}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={isIncluded}
                                                                        onChange={() => handleToggleMaterial(index, mat.id)}
                                                                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                                                    />
                                                                    <span>{mat.name}</span>
                                                                    {!isIncluded && (
                                                                        <span className="text-[10px] font-bold uppercase">($0 · Cliente)</span>
                                                                    )}
                                                                </label>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                <div className="flex justify-end pt-4 border-t border-slate-100">
                                    <div className="text-right">
                                        <span className="text-xs text-slate-400 uppercase font-bold tracking-wider">{t('budgets.estimatedTotal')}</span>
                                        <p className="text-2xl font-extrabold font-mono text-slate-900">
                                            ${Number(calculatedSubtotal || 0).toLocaleString(currentDateLocale, { minimumFractionDigits: 2 })}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-8 text-slate-400 text-sm border-2 border-dashed border-slate-100 rounded-xl">
                                {t('budgets.emptyItemsPrompt')}
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={processing || data.items.length === 0}
                            className="w-full sm:w-auto px-6 py-3 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 transition disabled:opacity-50 shadow-sm"
                        >
                            {t('common.saveAndIssue')}
                        </button>
                    </div>
                </form>
            </div>
        </AuthenticatedLayout>
    );
}