import { usePage } from '@inertiajs/react';
import { translations } from '@/i18n/translations';

export function useTranslation() {
    const { props } = usePage();

    const rawLocale = props.locale || 'es-AR';
    const shortLocale = rawLocale.split('-')[0]; // 'es-AR' -> 'es', 'pt-BR' -> 'pt', 'en-US' -> 'en'
    const serverDict = props.translations || {};
    const localDict = translations[shortLocale] || translations.es || {};

    const resolveKey = (source, key) => {
        if (!source || typeof source !== 'object') return undefined;

        // 1. Coincidencia directa (ej. "auth.email" en JSON plano)
        if (Object.prototype.hasOwnProperty.call(source, key)) {
            return source[key];
        }

        // 2. Búsqueda anidada (ej. { dashboard: { title: "..." } })
        const parts = key.split('.');
        let current = source;
        for (const part of parts) {
            if (current == null || typeof current !== 'object') {
                return undefined;
            }
            current = current[part];
        }
        return current;
    };

    const t = (key, replacements = {}, options = {}) => {
        let value =
            resolveKey(serverDict, key) ??
            resolveKey(localDict, key) ??
            resolveKey(translations.es, key);

        if (value === undefined || value === null) {
            value = options.defaultValue ?? key;
        }

        if (typeof value === 'string') {
            Object.keys(replacements).forEach((placeholder) => {
                value = value.replaceAll(`{${placeholder}}`, replacements[placeholder]);
            });
        }

        return value;
    };

    return { t, locale: shortLocale, fullLocale: rawLocale };
}