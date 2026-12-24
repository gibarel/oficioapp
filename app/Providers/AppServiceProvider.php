<?php

namespace App\Providers;

use App\Models\UserLoginLog;
use Illuminate\Auth\Events\Login;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        if ($this->app->environment('production')) {
            URL::forceScheme('https');
        }

        Vite::prefetch(concurrency: 3);

        Event::listen(Login::class, function (Login $event): void {
            $request = request();
            $user = $event->user;

            $user->forceFill([
                'last_login_at' => now(),
                'last_login_ip' => $request?->ip(),
            ])->save();

            UserLoginLog::create([
                'user_id' => $user->id,
                'ip_address' => $request?->ip(),
                'user_agent' => substr((string) $request?->userAgent(), 0, 500),
                'logged_in_at' => now(),
            ]);
        });
    }
}
