<?php

use App\Http\Controllers\AdminDashboardController;
use App\Http\Controllers\BudgetController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ResourceController;
use App\Http\Controllers\WorkController;
use App\Http\Controllers\WorkTemplateImportController;
use App\Http\Controllers\ClientController;
use App\Http\Controllers\PublicBudgetController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\TransactionController;
use App\Http\Controllers\GeminiAIController;
use App\Http\Controllers\GeminiAssistantController;
use App\Http\Controllers\FormulaController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Illuminate\Support\Facades\Auth;
use App\Http\Controllers\ScheduleController;

// Ruta raíz: Si está logueado va directo al dashboard, sino muestra la bienvenida
Route::get('/', function () {
    if (Auth::check()) {
        return redirect()->route('dashboard');
    }
    return Inertia::render('Welcome');
});

// Cambio de idioma (disponible para invitados y usuarios autenticados)
Route::post('/locale', function (Request $request) {
    $validated = $request->validate([
        'locale' => 'required|string|in:es-AR,pt-BR,en-US',
    ]);

    $request->session()->put('locale', $validated['locale']);

    if ($request->user()) {
        $request->user()->update(['locale' => $validated['locale']]);
    }

    return back();
})->name('locale.update');

// Ruta pública para clientes (visualizar presupuesto online sin estar logueado)
Route::get('/p/presupuesto/{uuid}', [PublicBudgetController::class, 'show'])->name('public.budgets.show');
Route::post('/p/presupuesto/{uuid}/status', [PublicBudgetController::class, 'updateStatus'])->name('public.budgets.status');

// Rutas protegidas para usuarios autenticados (Contratistas)
Route::middleware(['auth', 'verified'])->group(function () {
    // Dashboard principal
    Route::get('/dashboard', DashboardController::class)->name('dashboard');

    // Perfil de negocio y empresa
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::post('/profile/business', [ProfileController::class, 'updateBusiness'])->name('profile.business.update');

    // Transacciones y Finanzas
    Route::get('/transactions', [TransactionController::class, 'index'])->name('transactions.index');
    Route::post('/transactions', [TransactionController::class, 'store'])->name('transactions.store');
    Route::delete('/transactions/{transaction}', [TransactionController::class, 'destroy'])->name('transactions.destroy');

    // Módulos Principales (Trabajos, Insumos/Recursos con edición, Presupuestos, Clientes)
    Route::resource('works', WorkController::class);
    Route::post('/works/import/generate', [WorkTemplateImportController::class, 'generate'])
        ->name('works.import.generate');
    Route::post('/works/import/confirm', [WorkTemplateImportController::class, 'confirm'])
        ->name('works.import.confirm');

    Route::resource('resources', ResourceController::class)->only(['index', 'store', 'update', 'destroy']);
    Route::resource('budgets', BudgetController::class);
    Route::resource('clients', ClientController::class)->only(['index', 'store', 'update', 'destroy']);

    // PDF de Presupuestos
    Route::get('/budgets/{budget}/pdf', [BudgetController::class, 'downloadPdf'])->name('budgets.pdf');

    // Estado del Presupuesto
    Route::patch('/budgets/{budget}/status', [BudgetController::class, 'updateStatus'])->name('budgets.status.update');

    // Gemini IA
    Route::post('/ai/analyze', [GeminiAIController::class, 'analyze'])->name('ai.analyze');

    // IA Chat Assistant
    Route::post('/ai/chat', [GeminiAssistantController::class, 'chat'])->name('ai.chat');

    Route::post('/budgets/{budget}/incomes', [BudgetController::class, 'storeIncome'])->name('budgets.incomes.store');
    Route::post('/budgets/{budget}/expenses', [BudgetController::class, 'storeExpense'])->name('budgets.expenses.store');

    // Formulas
    Route::resource('formulas', FormulaController::class)->only(['index', 'store', 'update', 'destroy']);

    // importador
    Route::post('/resources/import/extract', [App\Http\Controllers\PriceListImportController::class, 'extract'])
        ->name('resources.import.extract');
    Route::post('/resources/import/confirm', [App\Http\Controllers\PriceListImportController::class, 'confirm'])
        ->name('resources.import.confirm');

    // Consola privada de administración (solo URL directa + is_admin)
    Route::middleware('admin')
        ->prefix('ops-console')
        ->name('admin.')
        ->group(function () {
            Route::get('/', [AdminDashboardController::class, 'index'])->name('dashboard');
            Route::get('/users/{user}', [AdminDashboardController::class, 'showUser'])->name('users.show');
        });

        // Calendario y jornadas de ejecución (días no consecutivos / reprogramaciones)
    Route::get('/calendar', [ScheduleController::class, 'index'])->name('calendar.index');
    Route::post('/budgets/{budget}/schedules', [ScheduleController::class, 'store'])->name('schedules.store');
    Route::patch('/schedules/{schedule}', [ScheduleController::class, 'update'])->name('schedules.update');
    Route::delete('/schedules/{schedule}', [ScheduleController::class, 'destroy'])->name('schedules.destroy');

});

require __DIR__.'/auth.php';
