<?php

namespace App\Http\Controllers;

use App\Models\Budget;
use App\Models\Client;
use App\Models\Resource;
use App\Models\Work;
use App\Services\BudgetCalculationService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class BudgetController extends Controller
{
    public function index(Request $request): Response
    {
        $budgets = $request->user()
            ->budgets()
            ->latest()
            ->get();

        return Inertia::render('Budgets/Index', [
            'budgets' => $budgets,
        ]);
    }

    public function create(BudgetCalculationService $calculator): Response
    {
        $user = auth()->user()->load('profile');

        $works = $user->works()->with('resources')->orderBy('name')->get()->map(function ($work) use ($calculator) {
            $calculation = $calculator->calculateWorkCost($work);

            $work->unit_price = $calculation['unit_price'];
            return $work;
        });

        $clients = Client::where('user_id', $user->id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'business_name', 'phone', 'address']);

        $resources = Resource::orderBy('type')
            ->orderBy('name')
            ->get();

        return Inertia::render('Budgets/Create', [
            'works' => $works,
            'clients' => $clients,
            'resources' => $resources,
            'defaultCurrency' => $user->profile?->currency ?: 'ARS',
            'defaultConditions' => $user->profile?->default_budget_conditions
                ?: 'Presupuesto válido por 15 días. Pago 50% anticipo y 50% contra entrega.',
        ]);
    }

    public function store(Request $request, BudgetCalculationService $calculator)
    {
        $validated = $request->validate([
            'client_id' => 'nullable|exists:clients,id',
            'client_name' => 'required|string|max:255',
            'client_phone' => 'nullable|string|max:50',
            'client_address' => 'nullable|string|max:255',
            'currency' => 'required|string|max:10',
            'execution_conditions' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.work_id' => 'nullable|exists:works,id',
            'items.*.resource_id' => 'nullable|integer',
            'items.*.resource_type' => 'nullable|string|max:30',
            'items.*.excluded_resource_ids' => 'nullable|array',
            'items.*.excluded_resource_ids.*' => 'integer',
            'items.*.description' => 'required|string|max:255',
            'items.*.calculation_method' => 'nullable|string|in:simple,intermediate,advanced',
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unit' => 'nullable|string|max:20',
            'items.*.unit_price' => 'required|numeric|min:0',
        ]);

        $clientId = null;
        if (!empty($validated['client_id'])) {
            $clientId = Client::where('id', $validated['client_id'])
                ->where('user_id', $request->user()->id)
                ->value('id');
        }

        $subtotalCostTotal = 0;
        $contingencyTotal = 0;
        $profitTotal = 0;
        $grandTotal = 0;

        $processedItemsData = [];

        foreach ($validated['items'] as $item) {
            $quantity = (float) $item['quantity'];
            $workId = $item['work_id'] ?? null;
            $resourceId = $item['resource_id'] ?? null;
            $resourceType = $item['resource_type'] ?? null;
            $excludedIds = $item['excluded_resource_ids'] ?? [];

            $detailedCalculation = null;

            if ($workId) {
                $work = $request->user()->works()->with('resources')->find($workId);
                if ($work) {
                    $detailedCalculation = $calculator->calculateWorkCost($work, $quantity, $excludedIds);
                }
            }

            if (!$detailedCalculation) {
                $unitPrice = (float) $item['unit_price'];
                $lineTotal = round($quantity * $unitPrice, 2);

                $breakdown = [];
                if ($resourceType) {
                    $breakdown[] = [
                        'resource_id' => $resourceId,
                        'name' => $item['description'],
                        'type' => $resourceType,
                        'quantity' => 1.0,
                        'unit_value' => $unitPrice,
                        'cost' => $unitPrice,
                        'client_acquired' => false,
                    ];
                }

                $detailedCalculation = [
                    'direct_costs' => $lineTotal,
                    'indirect_costs' => 0.0,
                    'subtotal_cost' => $lineTotal,
                    'contingency_amount' => 0.0,
                    'profit_amount' => 0.0,
                    'unit_price' => $unitPrice,
                    'total_price' => $lineTotal,
                    'breakdown' => $breakdown,
                ];
            }

            $subtotalCostTotal += $detailedCalculation['subtotal_cost'];
            $contingencyTotal += $detailedCalculation['contingency_amount'];
            $profitTotal += $detailedCalculation['profit_amount'];
            $grandTotal += $detailedCalculation['total_price'];

            $processedItemsData[] = [
                'work_id' => $workId,
                'work_name_snapshot' => $item['description'],
                'calculation_method_used' => $item['calculation_method'] ?? ($detailedCalculation['calculation_method'] ?? 'simple'),
                'details_snapshot' => json_encode($detailedCalculation),
                'description' => $item['description'],
                'quantity' => $quantity,
                'unit' => $item['unit'] ?? 'u.',
                'unit_price' => $detailedCalculation['unit_price'],
                'subtotal_price' => $detailedCalculation['subtotal_cost'],
                'total_price' => $detailedCalculation['total_price'],
            ];
        }

        $budget = $request->user()->budgets()->create([
            'uuid' => (string) Str::uuid(),
            'budget_number' => 'PRES-' . strtoupper(Str::random(8)),
            'client_id' => $clientId,
            'client_name' => $validated['client_name'],
            'client_phone' => $validated['client_phone'] ?? null,
            'client_address' => $validated['client_address'] ?? null,
            'currency' => $validated['currency'],
            'subtotal_cost' => round($subtotalCostTotal, 2),
            'contingency_amount' => round($contingencyTotal, 2),
            'profit_amount' => round($profitTotal, 2),
            'total_price' => round($grandTotal, 2),
            'status' => 'draft',
            'execution_conditions' => $validated['execution_conditions'] ?? null,
            'issued_at' => now(),
        ]);

        foreach ($processedItemsData as $itemData) {
            $budget->items()->create($itemData);
        }

        return redirect()->route('budgets.show', $budget->id)->with('success', 'Presupuesto generado correctamente.');
    }

    public function show(Budget $budget): Response
    {
        if ($budget->user_id !== auth()->id()) {
            abort(403, 'No autorizado.');
        }

        $budget->load(['items', 'incomes', 'expenses', 'schedules']);

        return Inertia::render('Budgets/Show', [
            'budget' => $budget,
        ]);
    }

    public function storeIncome(Request $request, Budget $budget)
    {
        if ($budget->user_id !== $request->user()->id) {
            abort(403, 'No autorizado.');
        }

        $validated = $request->validate([
            'concept' => 'required|string|max:255',
            'amount' => 'required|numeric|min:0.01',
            'payment_method' => 'nullable|string|max:100',
            'income_date' => 'nullable|date',
        ]);

        $budget->incomes()->create([
            'user_id' => $request->user()->id,
            'concept' => $validated['concept'],
            'amount' => $validated['amount'],
            'payment_method' => $validated['payment_method'] ?? 'efectivo',
            'income_date' => $validated['income_date'] ?? now()->toDateString(),
        ]);

        return back()->with('success', 'Cobro registrado en el presupuesto.');
    }

    public function storeExpense(Request $request, Budget $budget)
    {
        if ($budget->user_id !== $request->user()->id) {
            abort(403, 'No autorizado.');
        }

        $validated = $request->validate([
            'concept' => 'required|string|max:255',
            'amount' => 'required|numeric|min:0.01',
            'destination' => 'nullable|string|max:255',
            'expense_date' => 'nullable|date',
        ]);

        $budget->expenses()->create([
            'user_id' => $request->user()->id,
            'concept' => $validated['concept'],
            'amount' => $validated['amount'],
            'destination' => $validated['destination'] ?? null,
            'expense_date' => $validated['expense_date'] ?? now()->toDateString(),
        ]);

        return back()->with('success', 'Gasto registrado en el presupuesto.');
    }

    public function downloadPdf(Budget $budget)
    {
        $budget->load(['items', 'user.profile']);

        $pdf = Pdf::loadView('pdf.budget', compact('budget'));

        return $pdf->download("Presupuesto-{$budget->budget_number}.pdf");
    }

    public function destroy(Budget $budget)
    {
        if ($budget->user_id !== auth()->id()) {
            abort(403, 'No autorizado.');
        }

        $budget->items()->delete();
        $budget->delete();

        return redirect()->route('dashboard')->with('success', 'Presupuesto eliminado correctamente.');
    }

    public function updateStatus(Request $request, Budget $budget)
    {
        if ($budget->user_id !== auth()->id()) {
            abort(403, 'No autorizado.');
        }

        $validated = $request->validate([
            'status' => 'required|in:draft,accepted,rejected',
        ]);

        $budget->update([
            'status' => $validated['status'],
        ]);

        return back()->with('success', 'Estado del presupuesto actualizado correctamente.');
    }
}
