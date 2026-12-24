// resources/js/Pages/Admin/Dashboard.jsx
import React, { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';

export default function Dashboard({ filters, stats, users, recentLogins }) {
    const [search, setSearch] = useState(filters?.search || '');

    const handleSearch = (e) => {
        e.preventDefault();
        router.get('/ops-console', { search }, { preserveState: true, replace: true });
    };

    const cards = [
        ['Usuarios', stats.users_total],
        ['Activos 7d', stats.active_7d],
        ['Activos 30d', stats.active_30d],
        ['Insumos propios', stats.user_resources],
        ['Insumos globales', stats.global_resources],
        ['Trabajos', stats.works_total],
        ['Presupuestos', stats.budgets_total],
        ['Clientes', stats.clients_total],
        ['Fórmulas', stats.formulas_total],
        ['Movimientos', stats.transactions_total],
    ];

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
            <Head title="Ops Console" />
            <div className="max-w-7xl mx-auto space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold">OficioApp · Control de Uso</h1>
                        <p className="text-sm text-slate-400">Acceso restringido a administradores</p>
                    </div>
                    <Link href="/dashboard" className="text-sm text-indigo-400 hover:underline">
                        Volver al dashboard normal
                    </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {cards.map(([label, value]) => (
                        <div key={label} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">{label}</div>
                            <div className="text-2xl font-semibold mt-1">{value}</div>
                        </div>
                    ))}
                </div>

                <form onSubmit={handleSearch} className="flex gap-2">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre o email..."
                        className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm w-full max-w-md"
                    />
                    <button type="submit" className="bg-indigo-600 hover:bg-indigo-500 px-4 py-2 rounded-lg text-sm font-medium">
                        Buscar
                    </button>
                </form>

                <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-800/70 text-slate-300">
                            <tr>
                                <th className="p-3">Usuario</th>
                                <th className="p-3">Negocio</th>
                                <th className="p-3">Insumos</th>
                                <th className="p-3">Trabajos</th>
                                <th className="p-3">Presup.</th>
                                <th className="p-3">Clientes</th>
                                <th className="p-3">Logins</th>
                                <th className="p-3">Último acceso</th>
                                <th className="p-3">Detalle</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                            {users.data.map((u) => (
                                <tr key={u.id} className="hover:bg-slate-800/40">
                                    <td className="p-3">
                                        <div className="font-medium">{u.name} {u.is_admin ? '(Admin)' : ''}</div>
                                        <div className="text-xs text-slate-400">{u.email}</div>
                                    </td>
                                    <td className="p-3 text-slate-300">{u.profile?.business_name || '—'}</td>
                                    <td className="p-3">{u.own_resources_count}</td>
                                    <td className="p-3">{u.works_count}</td>
                                    <td className="p-3">{u.budgets_count}</td>
                                    <td className="p-3">{u.clients_count}</td>
                                    <td className="p-3">{u.login_logs_count}</td>
                                    <td className="p-3 text-xs text-slate-300">
                                        {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Nunca'}
                                        {u.last_login_ip ? <div className="text-slate-500">{u.last_login_ip}</div> : null}
                                    </td>
                                    <td className="p-3">
                                        <Link href={`/ops-console/users/${u.id}`} className="text-indigo-400 hover:underline">
                                            Ver datos
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <h2 className="text-base font-semibold mb-3">Últimos accesos</h2>
                    <div className="space-y-2 text-xs">
                        {recentLogins.map((log) => (
                            <div key={log.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-800/70 pb-2">
                                <span>
                                    <strong>{log.user?.name || `User #${log.user_id}`}</strong> ({log.user?.email})
                                </span>
                                <span className="text-slate-400">{log.ip_address || 'sin IP'}</span>
                                <span className="text-slate-300">{new Date(log.logged_in_at).toLocaleString()}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
