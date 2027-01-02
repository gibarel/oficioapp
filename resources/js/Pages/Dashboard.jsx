import React, { useState } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { useTranslation } from '@/Hooks/useTranslation';
import GeminiAssistantChat from '@/Components/GeminiAssistantChat';

const SCHEDULE_STATUS_BADGE = {
    planned: 'bg-indigo-100 text-indigo-800',
    done: 'bg-emerald-100 text-emerald-800',
    postponed: 'bg-amber-100 text-amber-800',
    cancelled: 'bg-slate-100 text-slate-600',
};

const SCHEDULE_STATUS_LABEL = {
    planned: 'Planificada',
    done: 'Realizada',
    postponed: 'Pospuesta',
    cancelled: 'Cancelada',
};

export default function Dashboard({
    auth,
    stats,
    recentBudgets,
    scheduleStats,
    upcomingSchedules = [],
}) {
    const user = auth?.user;
    const { t, locale } = useTranslation();
    const [isChatOpen, setIsChatOpen] = useState(false);

    const dateLocaleMap = { es: 'es-AR', pt: 'pt-BR', en: 'en-US' };
    const currentDateLocale = dateLocaleMap[locale] || 'es-AR';
    const activeClientsCount = Number(stats?.activeClientsCount || 0);

    const totalIncomes = Number(stats?.totalIncomesSum || 0);
    const totalExpenses = Number(stats?.totalExpensesSum || 0);
    const approvedProfit = Number(stats?.approvedProfitSum || 0);

    const todayScheduled = Number(scheduleStats?.today || 0);
    const upcomingWeekCount = Number(scheduleStats?.upcomingWeek || 0);
    const postponedCount = Number(scheduleStats?.postponed || 0);

    return (
        <AuthenticatedLayout
            user={user}
            header={
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                        <h2 className="font-bold text-xl text-slate-900 tracking-tight">
                            {t('common.hello')}, {user?.name || t('common.user')} 👋
                        </h2>
                        <p className="text-xs text-slate-500">{t('common.dashboardSubtitle')}</p>
                    </div>
                    <Link
                        href={route('budgets.create')}
                        className="w-full sm:w-auto text-center px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-xl hover:bg-slate-800 transition shadow-sm"
                    >
                        {t('common.newBudget')}
                    </Link>
                </div>
            }
        >
            <Head title={t('dashboard.title')} />

            <div className="py-6 max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 space-y-6">

                {/* Métricas Principales de Presupuestos */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {t('dashboard.totalBillable')}
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-slate-900 truncate">
                            ${Number(stats?.totalAmountSum || 0).toLocaleString(currentDateLocale, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </p>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {t('dashboard.issued')}
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-slate-900">
                            {stats?.totalIssued || 0}
                        </p>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {t('dashboard.approved')}
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-emerald-600">
                            {stats?.totalApproved || 0}
                        </p>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {t('dashboard.pendingCount')}
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-amber-600">
                            {stats?.totalDrafts || 0}
                        </p>
                    </div>
                </div>

                {/* Cobros, Gastos y Ganancia Estimada */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Cobros registrados
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-emerald-700 truncate">
                            ${totalIncomes.toLocaleString(currentDateLocale, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </p>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Gastos registrados
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-rose-700 truncate">
                            ${totalExpenses.toLocaleString(currentDateLocale, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </p>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-sm space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Ganancia estimada (aprobados)
                        </span>
                        <p className="text-lg sm:text-2xl font-black font-mono text-indigo-700 truncate">
                            ${approvedProfit.toLocaleString(currentDateLocale, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </p>
                    </div>
                </div>

                {/* Chat IA Colapsable */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                    <button
                        type="button"
                        onClick={() => setIsChatOpen((prev) => !prev)}
                        aria-expanded={isChatOpen}
                        className="w-full px-4 py-3.5 sm:px-5 flex items-center justify-between text-left hover:bg-slate-50/80 transition"
                    >
                        <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-indigo-600" />
                            <div>
                                <h4 className="font-bold text-slate-800 text-sm">
                                    Asistente Inteligente OficioApp
                                </h4>
                                <p className="text-xs text-slate-400">
                                    {isChatOpen
                                        ? 'Toca para ocultar el asistente'
                                        : 'Toca para consultar trabajos, recursos, presupuestos, clientes y finanzas'}
                                </p>
                            </div>
                        </div>

                        <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full shrink-0">
                            {isChatOpen ? 'Ocultar' : 'Abrir'}
                        </span>
                    </button>

                    {isChatOpen && (
                        <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/40">
                            <GeminiAssistantChat />
                        </div>
                    )}
                </div>

                {/* Accesos Rápidos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <Link
                        href={route('budgets.create')}
                        className="p-4 bg-indigo-600 text-white rounded-2xl flex items-center justify-between hover:bg-indigo-700 transition shadow-sm"
                    >
                        <div>
                            <p className="font-bold text-sm">{t('dashboard.createBudgetTitle')}</p>
                            <p className="text-xs text-indigo-100">{t('dashboard.createBudgetDesc')}</p>
                        </div>
                        <span className="text-xl font-bold">→</span>
                    </Link>

                    <Link
                        href={route('calendar.index')}
                        className="p-4 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:bg-slate-50 transition shadow-sm"
                    >
                        <div>
                            <div className="flex items-center gap-2">
                                <p className="font-bold text-sm text-slate-900">Calendario</p>
                                {postponedCount > 0 && (
                                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                                        {postponedCount}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-400">Jornadas y reprogramaciones</p>
                        </div>
                        <span className="text-lg text-slate-400">→</span>
                    </Link>

                    <Link
                        href={route('clients.index')}
                        className="p-4 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:bg-slate-50 transition shadow-sm"
                    >
                        <div>
                            <div className="flex items-center gap-2">
                                <p className="font-bold text-sm text-slate-900">Clientes</p>
                                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                    {activeClientsCount}
                                </span>
                            </div>
                            <p className="text-xs text-slate-400">Agenda y contactos frecuentes</p>
                        </div>
                        <span className="text-lg text-slate-400">→</span>
                    </Link>

                    <Link
                        href={route('works.index')}
                        className="p-4 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:bg-slate-50 transition shadow-sm"
                    >
                        <div>
                            <p className="font-bold text-sm text-slate-900">{t('dashboard.worksCatalogTitle')}</p>
                            <p className="text-xs text-slate-400">{t('dashboard.worksCatalogDesc')}</p>
                        </div>
                        <span className="text-lg text-slate-400">→</span>
                    </Link>

                    <Link
                        href={route('resources.index')}
                        className="p-4 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:bg-slate-50 transition shadow-sm"
                    >
                        <div>
                            <p className="font-bold text-sm text-slate-900">{t('dashboard.resourcesTitle')}</p>
                            <p className="text-xs text-slate-400">{t('dashboard.resourcesDesc')}</p>
                        </div>
                        <span className="text-lg text-slate-400">→</span>
                    </Link>
                </div>

                {/* Agenda y Jornadas de Trabajo */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                        <div>
                            <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                                Agenda y jornadas de trabajo
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Días programados, no consecutivos y reprogramaciones por clima o imprevistos
                            </p>
                        </div>
                        <Link
                            href={route('calendar.index')}
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 shrink-0"
                        >
                            Ver calendario →
                        </Link>
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100">
                        <div className="p-3.5 sm:p-4 text-center">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Hoy</span>
                            <p className="text-lg sm:text-xl font-black font-mono text-indigo-600 mt-0.5">
                                {todayScheduled}
                            </p>
                        </div>
                        <div className="p-3.5 sm:p-4 text-center">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Próx. 7 días</span>
                            <p className="text-lg sm:text-xl font-black font-mono text-slate-900 mt-0.5">
                                {upcomingWeekCount}
                            </p>
                        </div>
                        <div className="p-3.5 sm:p-4 text-center">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pospuestas</span>
                            <p className="text-lg sm:text-xl font-black font-mono text-amber-600 mt-0.5">
                                {postponedCount}
                            </p>
                        </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                        {upcomingSchedules?.map((ev) => (
                            <Link
                                key={ev.id}
                                href={route('calendar.index')}
                                className="p-3.5 sm:px-5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition text-sm"
                            >
                                <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                            {new Date(`${String(ev.date).slice(0, 10)}T12:00:00`).toLocaleDateString(currentDateLocale)}
                                        </span>
                                        <p className="font-semibold text-slate-900 truncate">
                                            {ev.budget?.budget_number ? `#${ev.budget.budget_number}` : 'Presupuesto'}
                                            {ev.budget?.client_name ? ` · ${ev.budget.client_name}` : ''}
                                        </p>
                                    </div>
                                    {ev.notes && (
                                        <p className="text-xs text-slate-400 truncate">{ev.notes}</p>
                                    )}
                                </div>

                                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-md shrink-0 ${
                                    SCHEDULE_STATUS_BADGE[ev.status] || SCHEDULE_STATUS_BADGE.planned
                                }`}>
                                    {SCHEDULE_STATUS_LABEL[ev.status] || ev.status}
                                </span>
                            </Link>
                        ))}

                        {(!upcomingSchedules || upcomingSchedules.length === 0) && (
                            <div className="p-6 text-center text-xs text-slate-400">
                                No hay jornadas próximas cargadas. Podés agendarlas desde el calendario.
                            </div>
                        )}
                    </div>
                </div>

                {/* Presupuestos Recientes */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                            {t('dashboard.recentBudgets')}
                        </h3>
                    </div>

                    <div className="divide-y divide-slate-100">
                        {recentBudgets?.map((b) => (
                            <Link
                                key={b.id}
                                href={route('budgets.show', b.id)}
                                className="p-4 flex items-center justify-between hover:bg-slate-50/80 transition block text-sm"
                            >
                                <div className="space-y-1 pr-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                                            #{b.budget_number}
                                        </span>
                                        <p className="font-bold text-slate-900 text-sm sm:text-base">{b.client_name}</p>
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        {t('common.issuedDate')}: {new Date(b.issued_at || b.created_at).toLocaleDateString(currentDateLocale)}
                                    </p>
                                </div>

                                <div className="text-right space-y-1.5 shrink-0">
                                    <p className="font-mono font-extrabold text-slate-900 text-sm sm:text-base">
                                        ${Number(b.total_price || 0).toLocaleString(currentDateLocale, { minimumFractionDigits: 2 })}
                                    </p>
                                    <div>
                                        <span className={`inline-block text-[10px] uppercase font-bold px-2 py-0.5 rounded-md ${
                                            b.status === 'accepted' ? 'bg-emerald-100 text-emerald-800' :
                                            b.status === 'rejected' ? 'bg-red-100 text-red-800' :
                                            'bg-amber-100 text-amber-800'
                                        }`}>
                                            {b.status === 'draft' ? t('status.pending') : t(`status.${b.status}`)}
                                        </span>
                                    </div>
                                </div>
                            </Link>
                        ))}

                        {(!recentBudgets || recentBudgets.length === 0) && (
                            <div className="p-8 text-center text-xs text-slate-400">
                                {t('dashboard.noRecentBudgets')}
                            </div>
                        )}
                    </div>
                </div>

            </div>
        </AuthenticatedLayout>
    );
}