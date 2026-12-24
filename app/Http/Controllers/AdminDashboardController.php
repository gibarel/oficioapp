<?php
// app/Http/Controllers/AdminDashboardController.php

namespace App\Http\Controllers;

use App\Models\Budget;
use App\Models\Client;
use App\Models\Formula;
use App\Models\Resource;
use App\Models\Transaction;
use App\Models\User;
use App\Models\UserLoginLog;
use App\Models\Work;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AdminDashboardController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->string('search'));

        $usersQuery = User::query()
            ->with('profile:id,user_id,business_name,trade_category,currency')
            ->withCount([
                'works',
                'budgets',
                'clients',
                'formulas',
                'transactions',
                'loginLogs',
                'resources as own_resources_count' => fn ($q) => $q->withoutGlobalScope('available_for_user'),
            ])
            ->orderByDesc('last_login_at')
            ->orderByDesc('id');

        if ($search !== '') {
            $usersQuery->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        $users = $usersQuery->paginate(20)->withQueryString();

        $allResources = Resource::withoutGlobalScope('available_for_user');

        $stats = [
            'users_total' => User::count(),
            'active_7d' => User::where('last_login_at', '>=', now()->subDays(7))->count(),
            'active_30d' => User::where('last_login_at', '>=', now()->subDays(30))->count(),
            'global_resources' => (clone $allResources)->whereNull('user_id')->count(),
            'user_resources' => (clone $allResources)->whereNotNull('user_id')->count(),
            'works_total' => Work::count(),
            'budgets_total' => Budget::count(),
            'clients_total' => Client::count(),
            'formulas_total' => Formula::count(),
            'transactions_total' => Transaction::count(),
        ];

        $recentLogins = UserLoginLog::with('user:id,name,email,is_admin')
            ->orderByDesc('logged_in_at')
            ->limit(40)
            ->get();

        return Inertia::render('Admin/Dashboard', [
            'filters' => ['search' => $search],
            'stats' => $stats,
            'users' => $users,
            'recentLogins' => $recentLogins,
        ]);
    }

    public function showUser(User $user): Response
    {
        $user->load('profile');

        $resources = Resource::withoutGlobalScope('available_for_user')
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $works = Work::where('user_id', $user->id)
            ->withCount('resources')
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $budgets = Budget::where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $clients = Client::where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $formulas = Formula::where('user_id', $user->id)
            ->withCount('items')
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $transactions = Transaction::where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $loginLogs = UserLoginLog::where('user_id', $user->id)
            ->orderByDesc('logged_in_at')
            ->limit(100)
            ->get();

        return Inertia::render('Admin/UserShow', [
            'targetUser' => $user,
            'resources' => $resources,
            'works' => $works,
            'budgets' => $budgets,
            'clients' => $clients,
            'formulas' => $formulas,
            'transactions' => $transactions,
            'loginLogs' => $loginLogs,
        ]);
    }
}
