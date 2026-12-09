<?php

namespace App\Http\Controllers;

use App\Models\Formula;
use App\Models\Resource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class FormulaController extends Controller
{
    public function index(Request $request): Response
    {
        $formulas = Formula::where('user_id', $request->user()->id)
            ->with(['items.resource', 'works:id,name'])
            ->latest()
            ->get();

        $resources = Resource::orderBy('type')
            ->orderBy('name')
            ->get([
                'id',
                'user_id',
                'type',
                'name',
                'use_unit',
                'unit_value',
                'purchase_unit',
                'conversion_factor',
                'acquisition_cost',
                'useful_life_months',
                'estimated_monthly_use_hours',
                'hourly_depreciation_rate',
            ]);

        $works = $request->user()
            ->works()
            ->orderBy('name')
            ->get(['id', 'name', 'reference_unit']);

        return Inertia::render('Formulas/Index', [
            'formulas' => $formulas,
            'resources' => $resources,
            'works' => $works,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $this->validateFormula($request);
        $user = $request->user();

        DB::transaction(function () use ($validated, $user) {
            $formula = Formula::create([
                'user_id' => $user->id,
                'title' => $validated['title'],
                'type' => $validated['type'],
                'trade' => $validated['trade'] ?? null,
                'steps' => $validated['steps'] ?? null,
                'times' => $validated['times'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]);

            $this->syncWorkIds($formula, $validated['work_ids'] ?? [], $user->id);
            $this->syncFormulaItems($formula, $validated['items'] ?? [], $user->id);
        });

        return back()->with('success', 'Registro guardado correctamente.');
    }

    public function update(Request $request, Formula $formula)
    {
        if ($formula->user_id !== $request->user()->id) {
            abort(403, 'No autorizado.');
        }

        $validated = $this->validateFormula($request);
        $user = $request->user();

        DB::transaction(function () use ($validated, $formula, $user) {
            $formula->update([
                'title' => $validated['title'],
                'type' => $validated['type'],
                'trade' => $validated['trade'] ?? null,
                'steps' => $validated['steps'] ?? null,
                'times' => $validated['times'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]);

            $this->syncWorkIds($formula, $validated['work_ids'] ?? [], $user->id);
            $formula->items()->delete();
            $this->syncFormulaItems($formula, $validated['items'] ?? [], $user->id);
        });

        return back()->with('success', 'Registro actualizado correctamente.');
    }

    public function destroy(Request $request, Formula $formula)
    {
        if ($formula->user_id !== $request->user()->id) {
            abort(403, 'No autorizado.');
        }

        $formula->delete();

        return back()->with('success', 'Registro eliminado.');
    }

    private function validateFormula(Request $request): array
    {
        return $request->validate([
            'title' => 'required|string|max:255',
            'type' => 'required|in:formula,receta,procedimiento',
            'trade' => 'nullable|string|max:100',
            'steps' => 'nullable|string',
            'times' => 'nullable|string',
            'notes' => 'nullable|string',
            'work_ids' => 'nullable|array',
            'work_ids.*' => 'integer',
            'items' => 'nullable|array',
            'items.*.mode' => 'nullable|in:existing,new,text',
            'items.*.resource_id' => 'nullable|integer',
            'items.*.name' => 'required_with:items|string|max:255',
            'items.*.type' => 'nullable|string|max:30',
            'items.*.quantity' => 'nullable|numeric|min:0',
            'items.*.unit' => 'nullable|string|max:30',
            'items.*.percentage' => 'nullable|numeric|min:0|max:1000',
            'items.*.detail' => 'nullable|string|max:255',
            'items.*.reference_unit_value' => 'nullable|numeric|min:0',
            'items.*.reference_purchase_unit' => 'nullable|string|max:30',
            'items.*.reference_conversion_factor' => 'nullable|numeric|min:0.0001',
            'items.*.reference_acquisition_cost' => 'nullable|numeric|min:0',
            'items.*.reference_useful_life_months' => 'nullable|integer|min:1',
            'items.*.reference_monthly_hours' => 'nullable|numeric|min:0.1',
        ]);
    }

    private function syncWorkIds(Formula $formula, array $workIds, int $userId): void
    {
        $validIds = \App\Models\Work::where('user_id', $userId)
            ->whereIn('id', array_map('intval', $workIds))
            ->pluck('id')
            ->toArray();

        $formula->works()->sync($validIds);
    }

    private function syncFormulaItems(Formula $formula, array $items, int $userId): void
    {
        foreach (array_values($items) as $index => $row) {
            $name = trim((string) ($row['name'] ?? ''));
            if ($name === '') {
                continue;
            }

            $type = $row['type'] ?? 'material';
            $mode = $row['mode'] ?? (!empty($row['resource_id']) ? 'existing' : 'text');
            $resourceId = null;

            if ($mode === 'existing' && !empty($row['resource_id'])) {
                $existing = Resource::find((int) $row['resource_id']);
                if ($existing) {
                    $resourceId = $existing->id;
                    $type = $existing->type ?: $type;
                }
            } elseif ($mode === 'new') {
                $unit = trim((string) ($row['unit'] ?? '')) ?: 'u.';
                $refUnitValue = isset($row['reference_unit_value']) && $row['reference_unit_value'] !== ''
                    ? (float) $row['reference_unit_value']
                    : 0.00;

                $resource = new Resource([
                    'user_id' => $userId,
                    'type' => $type,
                    'name' => $name,
                    'use_unit' => $unit,
                    'unit_value' => $refUnitValue,
                    'purchase_unit' => !empty($row['reference_purchase_unit']) ? trim($row['reference_purchase_unit']) : $unit,
                    'conversion_factor' => !empty($row['reference_conversion_factor']) ? (float) $row['reference_conversion_factor'] : 1.0000,
                    'acquisition_cost' => isset($row['reference_acquisition_cost']) && $row['reference_acquisition_cost'] !== ''
                        ? (float) $row['reference_acquisition_cost']
                        : null,
                    'useful_life_months' => isset($row['reference_useful_life_months']) && $row['reference_useful_life_months'] !== ''
                        ? (int) $row['reference_useful_life_months']
                        : null,
                    'estimated_monthly_use_hours' => isset($row['reference_monthly_hours']) && $row['reference_monthly_hours'] !== ''
                        ? (float) $row['reference_monthly_hours']
                        : null,
                    'is_sponsored' => false,
                ]);

                if ($type === 'asset') {
                    $resource->hourly_depreciation_rate = $resource->calculateDepreciationRate();
                }

                $resource->save();
                $resourceId = $resource->id;
            }

            $formula->items()->create([
                'resource_id' => $resourceId,
                'name' => $name,
                'type' => $type,
                'quantity' => isset($row['quantity']) && $row['quantity'] !== '' ? (float) $row['quantity'] : null,
                'unit' => !empty($row['unit']) ? trim((string) $row['unit']) : null,
                'percentage' => isset($row['percentage']) && $row['percentage'] !== '' ? (float) $row['percentage'] : null,
                'detail' => !empty($row['detail']) ? trim((string) $row['detail']) : null,
                'sort_order' => $index,
            ]);
        }
    }
}