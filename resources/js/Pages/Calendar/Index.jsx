import React, { useMemo, useState } from 'react';
import axios from 'axios';

const STATUS_META = {
    planned: {
        label: 'Planificada',
        badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        dot: 'bg-indigo-600',
    },
    done: {
        label: 'Realizada',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-600',
    },
    postponed: {
        label: 'Pospuesta',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
    },
    cancelled: {
        label: 'Cancelada',
        badge: 'bg-gray-100 text-gray-600 border-gray-200 line-through',
        dot: 'bg-gray-400',
    },
};

const DELAY_REASONS = [
    { value: 'clima', label: 'Clima / lluvia' },
    { value: 'falta_material', label: 'Falta de material' },
    { value: 'cliente', label: 'Disponibilidad del cliente' },
    { value: 'imprevisto', label: 'Imprevisto técnico' },
    { value: 'otro', label: 'Otro' },
];

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function formatBudgetLabel(budget) {
    if (!budget) return 'Presupuesto';
    const num = budget.budget_number ? `#${budget.budget_number}` : `Presupuesto #${budget.id}`;
    return budget.client_name ? `${num} · ${budget.client_name}` : num;
}

function shiftMonth(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function CalendarIndex({
    month: initialMonth,
    schedules: initialSchedules = [],
    summary: initialSummary = { today: 0, this_week: 0, postponed: 0 },
    budgets = [],
}) {
    const [month, setMonth] = useState(initialMonth || new Date().toISOString().slice(0, 7));
    const [schedules, setSchedules] = useState(initialSchedules);
    const [summary, setSummary] = useState(initialSummary);
    const [feedback, setFeedback] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    // Modal para agendar jornadas no consecutivas
    const [addOpen, setAddOpen] = useState(false);
    const [selectedBudgetId, setSelectedBudgetId] = useState(budgets[0]?.id || '');
    const [dateInput, setDateInput] = useState('');
    const [datesList, setDatesList] = useState([]);
    const [addNotes, setAddNotes] = useState('');
    const [submittingAdd, setSubmittingAdd] = useState(false);

    // Modal para editar / posponer / reprogramar una jornada
    const [editing, setEditing] = useState(null);
    const [editStatus, setEditStatus] = useState('planned');
    const [delayReason, setDelayReason] = useState('clima');
    const [rescheduledTo, setRescheduledTo] = useState('');
    const [editNotes, setEditNotes] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);

    const refreshMonth = async (targetMonth) => {
        setErrorMsg('');
        try {
            const { data } = await axios.get('/calendar', {
                params: { month: targetMonth },
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
            });
            if (data?.schedules) setSchedules(data.schedules);
            if (data?.summary) setSummary(data.summary);
        } catch {
            window.location.href = `/calendar?month=${targetMonth}`;
        }
    };

    const handleChangeMonth = (delta) => {
        const next = shiftMonth(month, delta);
        setMonth(next);
        window.location.href = `/calendar?month=${next}`;
    };

    const calendarDays = useMemo(() => {
        const [y, m] = month.split('-').map(Number);
        const firstDay = new Date(y, m - 1, 1);
        const lastDay = new Date(y, m, 0);
        const startOffset = (firstDay.getDay() + 6) % 7; // Lunes = 0

        const cells = [];
        for (let i = 0; i < startOffset; i++) {
            cells.push({ dateStr: null, dayNumber: null });
        }
        for (let day = 1; day <= lastDay.getDate(); day++) {
            const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            cells.push({ dateStr, dayNumber: day });
        }
        return cells;
    }, [month]);

    const schedulesByDate = useMemo(() => {
        const map = {};
        for (const s of schedules) {
            const key = String(s.date).slice(0, 10);
            if (!map[key]) map[key] = [];
            map[key].push(s);
        }
        return map;
    }, [schedules]);

    const addDateToBatch = () => {
        if (!dateInput) return;
        if (!datesList.includes(dateInput)) {
            setDatesList((prev) => [...prev, dateInput].sort());
        }
        setDateInput('');
    };

    const handleCreateSchedules = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setFeedback('');
        const dates = datesList.length ? datesList : (dateInput ? [dateInput] : []);
        if (!selectedBudgetId || !dates.length) {
            setErrorMsg('Elegí un presupuesto y al menos una fecha.');
            return;
        }
        setSubmittingAdd(true);
        try {
            const { data } = await axios.post(`/budgets/${selectedBudgetId}/schedules`, {
                dates,
                notes: addNotes || null,
            });
            setFeedback(data.message || 'Jornadas agregadas.');
            setAddOpen(false);
            setDatesList([]);
            setDateInput('');
            setAddNotes('');
            await refreshMonth(month);
        } catch (err) {
            setErrorMsg(err?.response?.data?.message || 'No se pudieron agendar las jornadas.');
        } finally {
            setSubmittingAdd(false);
        }
    };

    const openEditModal = (item) => {
        setEditing(item);
        setEditStatus(item.status || 'planned');
        setDelayReason(item.delay_reason || 'clima');
        setRescheduledTo(item.rescheduled_to ? String(item.rescheduled_to).slice(0, 10) : '');
        setEditNotes(item.notes || '');
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editing) return;
        setErrorMsg('');
        setFeedback('');
        setSavingEdit(true);
        try {
            await axios.patch(`/schedules/${editing.id}`, {
                status: editStatus,
                delay_reason: editStatus === 'postponed' ? delayReason : null,
                rescheduled_to: editStatus === 'postponed' && rescheduledTo ? rescheduledTo : null,
                notes: editNotes || null,
            });
            setFeedback('Jornada actualizada.');
            setEditing(null);
            await refreshMonth(month);
        } catch (err) {
            setErrorMsg(err?.response?.data?.message || 'No se pudo actualizar la jornada.');
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDeleteSchedule = async (id) => {
        setErrorMsg('');
        try {
            await axios.delete(`/schedules/${id}`);
            setSchedules((prev) => prev.filter((s) => s.id !== id));
            setEditing(null);
            setFeedback('Jornada eliminada.');
        } catch {
            setErrorMsg('No se pudo eliminar la jornada.');
        }
    };

    return (
        <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Calendario de trabajos</h1>
                    <p className="text-sm text-gray-500">
                        Organizá jornadas no consecutivas, marcá avances y registrá retrasos por clima o imprevistos.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => handleChangeMonth(-1)}
                        className="rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
                    >
                        ← Mes anterior
                    </button>
                    <span className="min-w-28 text-center text-sm font-semibold">{month}</span>
                    <button
                        type="button"
                        onClick={() => handleChangeMonth(1)}
                        className="rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
                    >
                        Mes siguiente →
                    </button>
                    <button
                        type="button"
                        onClick={() => setAddOpen(true)}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                    >
                        + Agendar jornadas
                    </button>
                </div>
            </div>

            {feedback && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                    {feedback}
                </div>
            )}
            {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                    {errorMsg}
                </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border bg-white p-4">
                    <div className="text-xs font-medium text-gray-500">Hoy</div>
                    <div className="mt-1 text-2xl font-bold text-indigo-600">{summary.today ?? 0}</div>
                </div>
                <div className="rounded-xl border bg-white p-4">
                    <div className="text-xs font-medium text-gray-500">Pendientes esta semana</div>
                    <div className="mt-1 text-2xl font-bold text-gray-900">{summary.this_week ?? 0}</div>
                </div>
                <div className="rounded-xl border bg-white p-4">
                    <div className="text-xs font-medium text-gray-500">Pospuestas (clima / otros)</div>
                    <div className="mt-1 text-2xl font-bold text-amber-600">{summary.postponed ?? 0}</div>
                </div>
            </div>

            <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
                <div className="grid grid-cols-7 border-b bg-gray-50 text-center text-xs font-semibold text-gray-600">
                    {WEEKDAYS.map((d) => (
                        <div key={d} className="py-2.5">{d}</div>
                    ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-y">
                    {calendarDays.map((cell, idx) => {
                        const daySchedules = cell.dateStr ? (schedulesByDate[cell.dateStr] || []) : [];
                        return (
                            <div key={idx} className="min-h-28 p-2 align-top">
                                {cell.dayNumber && (
                                    <>
                                        <div className="mb-1 flex items-center justify-between text-xs font-medium text-gray-500">
                                            <span>{cell.dayNumber}</span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDatesList([cell.dateStr]);
                                                    setAddOpen(true);
                                                }}
                                                className="text-[11px] text-indigo-600 hover:underline"
                                                title="Agendar en este día"
                                            >
                                                +
                                            </button>
                                        </div>
                                        <div className="space-y-1">
                                            {daySchedules.map((ev) => {
                                                const meta = STATUS_META[ev.status] || STATUS_META.planned;
                                                return (
                                                    <button
                                                        key={ev.id}
                                                        type="button"
                                                        onClick={() => openEditModal(ev)}
                                                        className={`flex w-full items-center gap-1.5 rounded border px-1.5 py-1 text-left text-[11px] ${meta.badge}`}
                                                        title={ev.notes || meta.label}
                                                    >
                                                        <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
                                                        <span className="truncate">
                                                            {formatBudgetLabel(ev.budget)}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {addOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <form
                        onSubmit={handleCreateSchedules}
                        className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl"
                    >
                        <div className="flex items-center justify-between border-b pb-2">
                            <h2 className="text-lg font-semibold">Agendar jornadas no consecutivas</h2>
                            <button type="button" onClick={() => setAddOpen(false)} className="text-sm text-gray-500">
                                Cerrar
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-700">Presupuesto</label>
                            <select
                                value={selectedBudgetId}
                                onChange={(e) => setSelectedBudgetId(e.target.value)}
                                className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                            >
                                {budgets.map((b) => (
                                    <option key={b.id} value={b.id}>{formatBudgetLabel(b)}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-700">Agregar días</label>
                            <div className="mt-1 flex gap-2">
                                <input
                                    type="date"
                                    value={dateInput}
                                    onChange={(e) => setDateInput(e.target.value)}
                                    className="flex-1 rounded-lg border-gray-300 text-sm"
                                />
                                <button
                                    type="button"
                                    onClick={addDateToBatch}
                                    className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-gray-50"
                                >
                                    Sumar día
                                </button>
                            </div>
                            {datesList.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {datesList.map((d) => (
                                        <span
                                            key={d}
                                            className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs text-indigo-700"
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
                            <label className="block text-xs font-medium text-gray-700">Notas (opcional)</label>
                            <textarea
                                rows={2}
                                value={addNotes}
                                onChange={(e) => setAddNotes(e.target.value)}
                                placeholder="Ej. Lunes y miércoles colocación; viernes terminación"
                                className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setAddOpen(false)}
                                className="rounded-lg border px-4 py-2 text-sm"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={submittingAdd}
                                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                            >
                                {submittingAdd ? 'Guardando...' : 'Guardar jornadas'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <form
                        onSubmit={handleSaveEdit}
                        className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl"
                    >
                        <div className="flex items-center justify-between border-b pb-2">
                            <div>
                                <h2 className="text-lg font-semibold">Jornada {String(editing.date).slice(0, 10)}</h2>
                                <p className="text-xs text-gray-500">{formatBudgetLabel(editing.budget)}</p>
                            </div>
                            <button type="button" onClick={() => setEditing(null)} className="text-sm text-gray-500">
                                Cerrar
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-gray-700">Estado</label>
                            <select
                                value={editStatus}
                                onChange={(e) => setEditStatus(e.target.value)}
                                className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                            >
                                <option value="planned">Planificada</option>
                                <option value="done">Realizada</option>
                                <option value="postponed">Pospuesta (retraso)</option>
                                <option value="cancelled">Cancelada</option>
                            </select>
                        </div>

                        {editStatus === 'postponed' && (
                            <>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Motivo del retraso</label>
                                    <select
                                        value={delayReason}
                                        onChange={(e) => setDelayReason(e.target.value)}
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    >
                                        {DELAY_REASONS.map((r) => (
                                            <option key={r.value} value={r.value}>{r.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">
                                        Reprogramar para (crea jornada nueva)
                                    </label>
                                    <input
                                        type="date"
                                        value={rescheduledTo}
                                        onChange={(e) => setRescheduledTo(e.target.value)}
                                        className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                                    />
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-xs font-medium text-gray-700">Observaciones</label>
                            <textarea
                                rows={2}
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                className="mt-1 w-full rounded-lg border-gray-300 text-sm"
                            />
                        </div>

                        <div className="flex items-center justify-between pt-2">
                            <button
                                type="button"
                                onClick={() => handleDeleteSchedule(editing.id)}
                                className="rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                                Eliminar jornada
                            </button>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditing(null)}
                                    className="rounded-lg border px-4 py-2 text-sm"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingEdit}
                                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                    {savingEdit ? 'Guardando...' : 'Guardar'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
