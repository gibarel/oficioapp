// resources/js/Pages/Admin/UserShow.jsx
import React, { useState } from 'react';
import { Head, Link } from '@inertiajs/react';

export default function UserShow({ targetUser, resources, works, budgets, clients, formulas, transactions, loginLogs }) {
    const [tab, setTab] = useState('resources');

    const tabs = [
        ['resources', `Insumos (${resources.length})`],
        ['works', `Trabajos (${works.length})`],
        ['budgets', `Presupuestos (${budgets.length})`],
        ['clients', `Clientes (${clients.length})`],
        ['formulas', `Fórmulas (${formulas.length})`],
        ['transactions', `Movimientos (${transactions.length})`],
        ['logins', `Accesos (${loginLogs.length})`],
    ];

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
            <Head title={`Admin · ${targetUser.name}`} />
            <div className="max-w-7xl mx-auto space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold">{targetUser.name}</h1>
                        <p className="text-sm text-slate-400">
                            {targetUser.email} · {targetUser.profile?.business_name || 'Sin perfil de negocio'}
                        </p>
                    </div>
                    <Link href="/ops-console" className="text-sm text-indigo-400 hover:underline">
                        ← Volver al listado
                    </Link>
                </div>

                <div className="flex flex-wrap gap-2">
                    {tabs.map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => setTab(key)}
                            className={`px-3 py-2 rounded-lg text-sm ${tab === key ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-300 border border-slate-800'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 overflow-x-auto text-sm">
                    {tab === 'resources' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Nombre</th><th>Tipo</th><th>Unidad</th><th>Valor</th></tr></thead>
                            <tbody>{resources.map((r) => <tr key={r.id} className="border-b border-slate-800/50"><td className="py-2">{r.name}</td><td>{r.type}</td><td>{r.use_unit}</td><td>{r.unit_value}</td></tr>)}</tbody>
                        </table>
                    )}
                    {tab === 'works' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Nombre</th><th>Método</th><th>Precio base</th><th>Recursos</th></tr></thead>
                            <tbody>{works.map((w) => <tr key={w.id} className="border-b border-slate-800/50"><td className="py-2">{w.name}</td><td>{w.calculation_method}</td><td>{w.base_price}</td><td>{w.resources_count}</td></tr>)}</tbody>
                        </table>
                    )}
                    {tab === 'budgets' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Número</th><th>Cliente</th><th>Estado</th><th>Total</th></tr></thead>
                            <tbody>{budgets.map((b) => <tr key={b.id} className="border-b border-slate-800/50"><td className="py-2">{b.budget_number || b.id}</td><td>{b.client_name}</td><td>{b.status}</td><td>{b.total_price} {b.currency}</td></tr>)}</tbody>
                        </table>
                    )}
                    {tab === 'clients' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Nombre</th><th>Teléfono</th><th>Email</th></tr></thead>
                            <tbody>{clients.map((c) => <tr key={c.id} className="border-b border-slate-800/50"><td className="py-2">{c.name}</td><td>{c.phone || '—'}</td><td>{c.email || '—'}</td></tr>)}</tbody>
                        </table>
                    )}
                    {tab === 'formulas' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Título</th><th>Tipo</th><th>Rubro</th><th>Ítems</th></tr></thead>
                            <tbody>{formulas.map((f) => <tr key={f.id} className="border-b border-slate-800/50"><td className="py-2">{f.title}</td><td>{f.type}</td><td>{f.trade || '—'}</td><td>{f.items_count}</td></tr>)}</tbody>
                        </table>
                    )}
                    {tab === 'transactions' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Tipo</th><th>Monto</th><th>Descripción</th><th>Fecha</th></tr></thead>
                            <tbody>{transactions.map((t) => <tr key={t.id} className="border-b border-slate-800/50"><td className="py-2">{t.type}</td><td>{t.amount}</td><td>{t.description || '—'}</td><td>{t.created_at}</td></tr>)}</tbody>
                        </table>
                    )}
                    {tab === 'logins' && (
                        <table className="w-full text-left">
                            <thead><tr className="text-slate-400 border-b border-slate-800"><th className="py-2">Fecha</th><th>IP</th><th>User Agent</th></tr></thead>
                            <tbody>{loginLogs.map((l) => <tr key={l.id} className="border-b border-slate-800/50"><td className="py-2">{new Date(l.logged_in_at).toLocaleString()}</td><td>{l.ip_address || '—'}</td><td className="max-w-md truncate">{l.user_agent || '—'}</td></tr>)}</tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}
