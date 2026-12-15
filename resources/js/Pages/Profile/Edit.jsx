import React, { useState } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm, usePage } from '@inertiajs/react';
import InputError from '@/Components/InputError';
import UpdatePasswordForm from './Partials/UpdatePasswordForm';
import DeleteUserForm from './Partials/DeleteUserForm';
import { useTranslation } from '@/Hooks/useTranslation';

export default function Edit({ auth, profile }) {
    const { flash } = usePage().props;
    const { t } = useTranslation();

    const { data, setData, post, processing, errors, recentlySuccessful } = useForm({
        name: auth.user.name || '',
        business_name: profile?.business_name || '',
        business_address: profile?.business_address || '',
        trade_category: profile?.trade_category || '',
        hourly_rate_reference: profile?.hourly_rate_reference || '',
        currency: profile?.currency || 'ARS',
        locale: auth.user.locale || 'es',
        phone: auth.user.phone || '',
        show_global_data: profile?.show_global_data ?? true,
        default_budget_conditions:
            profile?.default_budget_conditions ||
            'Presupuesto válido por 15 días. Pago 50% anticipo y 50% contra entrega.',
        logo: null,
        remove_logo: false,
    });

    const [logoPreview, setLogoPreview] = useState(
        profile?.logo_path ? `/storage/${profile.logo_path}` : null
    );
    const [showAccountSecurity, setShowAccountSecurity] = useState(false);

    const handleLogoChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setData((prev) => ({
                ...prev,
                logo: file,
                remove_logo: false,
            }));
            setLogoPreview(URL.createObjectURL(file));
        }
    };

    const handleRemoveLogo = () => {
        setData((prev) => ({
            ...prev,
            logo: null,
            remove_logo: true,
        }));
        setLogoPreview(null);
    };

    const submit = (e) => {
        e.preventDefault();
        post(route('profile.business.update'), {
            preserveScroll: true,
        });
    };

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={
                <div>
                    <h2 className="font-bold text-2xl text-slate-900 tracking-tight">
                        {t('settings.title', { defaultValue: 'Configuración' })}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Identidad del emprendimiento, encabezado de presupuestos, idioma y preferencias del catálogo
                    </p>
                </div>
            }
        >
            <Head title="Configuración" />

            <div className="py-8 max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
                {flash?.success && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
                        {flash.success}
                    </div>
                )}

                <form onSubmit={submit} className="space-y-6">
                    {/* Bloque 1: Identidad y Presupuestos */}
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6">
                        <div>
                            <h3 className="text-base font-bold text-slate-900">Identidad del emprendimiento</h3>
                            <p className="text-xs text-slate-500">
                                Estos datos y el logo aparecen como encabezado en tus presupuestos y PDF
                            </p>
                        </div>

                        {/* Logo */}
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                                {t('profile.logoLabel', { defaultValue: 'Logo Comercial / Identidad' })}
                            </label>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                <div className="w-20 h-20 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-center overflow-hidden shrink-0">
                                    {logoPreview ? (
                                        <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-xs text-slate-400">Sin logo</span>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={handleLogoChange}
                                            className="text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 transition cursor-pointer"
                                        />
                                        {logoPreview && (
                                            <button
                                                type="button"
                                                onClick={handleRemoveLogo}
                                                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-100 transition"
                                            >
                                                Quitar logo
                                            </button>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-slate-400">
                                        Formato JPG, PNG o WEBP. Máximo 2MB.
                                    </p>
                                </div>
                            </div>
                            <InputError message={errors.logo} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Nombre del responsable / profesional
                                </label>
                                <input
                                    type="text"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    required
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900"
                                />
                                <InputError message={errors.name} />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Nombre del emprendimiento (visible en presupuestos)
                                </label>
                                <input
                                    type="text"
                                    value={data.business_name}
                                    onChange={(e) => setData('business_name', e.target.value)}
                                    placeholder="Ej: Electricidad Integral & Soluciones"
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900"
                                />
                                <InputError message={errors.business_name} />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Rubro / Oficio
                                </label>
                                <input
                                    type="text"
                                    value={data.trade_category}
                                    onChange={(e) => setData('trade_category', e.target.value)}
                                    placeholder="Ej: Bioconstrucción, Electricidad"
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900"
                                />
                                <InputError message={errors.trade_category} />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Teléfono / WhatsApp
                                </label>
                                <input
                                    type="text"
                                    value={data.phone}
                                    onChange={(e) => setData('phone', e.target.value)}
                                    placeholder="Ej: +54 9 11 1234-5678"
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900"
                                />
                                <InputError message={errors.phone} />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Ciudad / Dirección comercial
                                </label>
                                <input
                                    type="text"
                                    value={data.business_address}
                                    onChange={(e) => setData('business_address', e.target.value)}
                                    placeholder="Ej: Mar del Plata, Buenos Aires"
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900"
                                />
                                <InputError message={errors.business_address} />
                            </div>
                        </div>
                    </div>

                    {/* Bloque 2: Preferencias generales y catálogo */}
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-5">
                        <div>
                            <h3 className="text-base font-bold text-slate-900">Preferencias del sistema</h3>
                            <p className="text-xs text-slate-500">
                                Idioma de la interfaz, moneda base y visibilidad de datos globales precargados
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Idioma de la aplicación
                                </label>
                                <select
                                    value={data.locale}
                                    onChange={(e) => setData('locale', e.target.value)}
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900 cursor-pointer"
                                >
                                    <option value="es">Español</option>
                                    <option value="pt">Português</option>
                                    <option value="en">English</option>
                                </select>
                                <InputError message={errors.locale} />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Moneda por defecto
                                </label>
                                <select
                                    value={data.currency}
                                    onChange={(e) => setData('currency', e.target.value)}
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900 cursor-pointer"
                                >
                                    <option value="ARS">ARS ($) - Peso Argentino</option>
                                    <option value="BRL">BRL (R$) - Real Brasileño</option>
                                    <option value="USD">USD ($) - Dólar Estadounidense</option>
                                </select>
                                <InputError message={errors.currency} />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Tarifa horaria referencia ($)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={data.hourly_rate_reference}
                                    onChange={(e) => setData('hourly_rate_reference', e.target.value)}
                                    placeholder="0.00"
                                    className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900 font-mono"
                                />
                                <InputError message={errors.hourly_rate_reference} />
                            </div>
                        </div>

                        {/* Toggle Datos Globales */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-4">
                            <div>
                                <p className="text-sm font-bold text-slate-900">
                                    Mostrar datos globales precargados
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Incluye insumos, herramientas y referencias generales del sistema junto con los que vos cargaste. Si lo desactivás, verás solo tus registros propios.
                                </p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                <input
                                    type="checkbox"
                                    checked={Boolean(data.show_global_data)}
                                    onChange={(e) => setData('show_global_data', e.target.checked)}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                            </label>
                        </div>

                        {/* Condiciones por defecto de presupuestos */}
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Condiciones generales por defecto en presupuestos
                            </label>
                            <textarea
                                rows={2}
                                value={data.default_budget_conditions}
                                onChange={(e) => setData('default_budget_conditions', e.target.value)}
                                placeholder="Ej: Presupuesto válido por 15 días. Pago 50% anticipo y 50% contra entrega."
                                className="w-full bg-slate-50 border-slate-200 text-slate-800 rounded-xl text-sm focus:ring-slate-900 focus:border-slate-900"
                            />
                            <InputError message={errors.default_budget_conditions} />
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                        {recentlySuccessful && (
                            <span className="text-xs text-emerald-600 font-semibold">
                                ✓ Configuración guardada
                            </span>
                        )}
                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full sm:w-auto ml-auto px-6 py-3 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition shadow-sm disabled:opacity-50"
                        >
                            Guardar configuración
                        </button>
                    </div>
                </form>

                {/* Seguridad y Cuenta */}
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                    <button
                        type="button"
                        onClick={() => setShowAccountSecurity((prev) => !prev)}
                        className="w-full flex items-center justify-between text-left"
                    >
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Seguridad y cuenta</h3>
                            <p className="text-xs text-slate-500">Cambiar contraseña o eliminar cuenta</p>
                        </div>
                        <span className="text-xs font-bold text-slate-500">
                            {showAccountSecurity ? 'Ocultar ▲' : 'Mostrar ▼'}
                        </span>
                    </button>

                    {showAccountSecurity && (
                        <div className="pt-4 border-t border-slate-100 space-y-8">
                            <UpdatePasswordForm />
                            <div className="pt-6 border-t border-slate-100">
                                <DeleteUserForm />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}