import { usePage } from '@inertiajs/react';

export function useTranslation() {
    const { props } = usePage();

    const locale = props.locale || 'es-AR';
    const dict = props.translations || {};

    const resolveKey = (source, key) => {
        if (!source || typeof source !== 'object') return undefined;

        // 1. Coincidencia directa (ej. "auth.email" en JSON plano)
        if (Object.prototype.hasOwnProperty.call(source, key)) {
            return source[key];
        }

        // 2. Búsqueda anidada (ej. { auth: { email: "..." } })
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
        let value = resolveKey(dict, key);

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

    return { t, locale };
}