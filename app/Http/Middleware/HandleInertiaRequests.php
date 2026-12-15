<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $sessionLocale = $request->session()->get('locale');
        $chosenLocale = $user?->locale ?: $sessionLocale;

        if ($chosenLocale && in_array($chosenLocale, ['es-AR', 'pt-BR', 'en-US'], true)) {
            app()->setLocale($chosenLocale);
        }

        $locale = app()->getLocale();

        return array_merge(parent::share($request), [
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'locale' => $user->locale ?: $locale,
                ] : null,
            ],
            'locale' => $locale,
            'translations' => function () use ($locale) {
                $langPath = lang_path("{$locale}.json");
                return file_exists($langPath)
                    ? (json_decode(file_get_contents($langPath), true) ?? [])
                    : [];
            },
        ]);
    }
}