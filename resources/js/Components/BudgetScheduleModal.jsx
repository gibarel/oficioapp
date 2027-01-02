import React, { useState } from 'react';
import axios from 'axios';

export default function BudgetScheduleModal({ budget, items = [], open, onClose, onSaved }) {
    const [dateInput, setDateInput] = useState('');
    const [datesList, setDatesList] = useState([]);
    const [selectedItemId, setSelectedItemId] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    if (!open || !budget) return null;

    const addDate = () => {
        if (!dateInput) return;
        if (!datesList.includes(dateInput)) {
            setDatesList((prev) => [...prev, dateInput].sort());
        }
        setDateInput('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        const dates = datesList.length ? datesList : (dateInput ? [dateInput] : []);
        if (!dates.length) {
            setError('Agregá al menos una fecha.');
            return;
        }

        setSaving(true);
        try {
            const { data } = await axios.post(`/budgets/${budget.id}/schedules`, {
                dates,
                budget_item_id: selectedItemId || null,
                notes: notes || null,
            });
            setDatesList([]);
            setDateInput('');
            setNotes('');
            setSelectedItemId('');
            onSaved?.(data);
            onClose?.();
        } catch (err) {
            setError(err?.response?.data?.message || 'No se pudieron guardar las jornadas.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
            >
                <div className="flex items-center justify-between border-b pb-2">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">
                            Agendar jornadas · #{budget.budget_number || budget.id}
                        </h3>
                        <p className="text-xs text-slate-500">{budget.client_name}</p>
                    </div>
                    <button type="button" onClick={onClose} className="text-xs text-slate-500 hover:text-slate-800">
                        Cerrar
                    </button>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {error}
                    </div>
                )}

                {items.length > 0 && (
                    <div>
                        <label className="block text-xs font-medium text-slate-700">
                            Trabajo / ítem (opcional)
                        </label>
                        <select
                            value={selectedItemId}
                            onChange={(e) => setSelectedItemId(e.target.value)}
                            className="mt-1 w-full rounded-lg border-slate-300 text-sm"
                        >
                            <option value="">Presupuesto completo</option>
                            {items.map((it) => (
                                <option key={it.id} value={it.id}>
                                    {it.name || it.description || `Ítem #${it.id}`}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div>
                    <label className="block text-xs font-medium text-slate-700">
                        Días de trabajo (pueden ser salteados)
                    </label>
                    <div className="mt-1 flex gap-2">
                        <input
                            type="date"
                            value={dateInput}
                            onChange={(e) => setDateInput(e.target.value)}
                            className="flex-1 rounded-lg border-slate-300 text-sm"
                        />
                        <button
                            type="button"
                            onClick={addDate}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50"
                        >
                            + Día
                        </button>
                    </div>
                    {datesList.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {datesList.map((d) => (
                                <span
                                    key={d}
                                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
                                >
                                    {d}
                                    <button
                                        type="button"
                                        onClick={() => setDatesList((prev) => prev.filter((x) => x !== d))}
                                        className="font-bold"
                                    >
                                        ×
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                <div>
                    <label className="block text-xs font-medium text-slate-700">Notas</label>
                    <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ej. Lunes y miércoles colocación; viernes terminación"
                        className="mt-1 w-full rounded-lg border-slate-300 text-sm"
                    />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {saving ? 'Guardando...' : 'Guardar en calendario'}
                    </button>
                </div>
            </form>
        </div>
    );
}