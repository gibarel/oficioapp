import ApplicationLogo from '@/Components/ApplicationLogo';
import { Link, router, usePage } from '@inertiajs/react';

const LOCALE_OPTIONS = [
    { code: 'es-AR', label: 'ES' },
    { code: 'pt-BR', label: 'PT' },
    { code: 'en-US', label: 'EN' },
];

export default function GuestLayout({ children }) {
    const { locale } = usePage().props;
    const currentLocale = locale || 'es-AR';

    const handleChangeLocale = (nextLocale) => {
        if (nextLocale === currentLocale) return;
        router.post(
            '/locale',
            { locale: nextLocale },
            {
                preserveScroll: true,
            }
        );
    };

    return (
        <div className="flex min-h-screen flex-col items-center bg-gray-100 pt-6 sm:justify-center sm:pt-0">
            <div className="w-full sm:max-w-md px-6 sm:px-0 flex justify-end mb-2">
                <div className="inline-flex rounded-lg bg-white p-1 shadow-sm border border-gray-200">
                    {LOCALE_OPTIONS.map((opt) => (
                        <button
                            key={opt.code}
                            type="button"
                            onClick={() => handleChangeLocale(opt.code)}
                            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                                currentLocale === opt.code
                                    ? 'bg-gray-900 text-white'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            <div>
                <Link href="/">
                    <ApplicationLogo className="h-20 w-20 fill-current text-gray-500" />
                </Link>
            </div>

            <div className="mt-6 w-full overflow-hidden bg-white px-6 py-4 shadow-md sm:max-w-md sm:rounded-lg">
                {children}
            </div>
        </div>
    );
}