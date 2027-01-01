<?php

namespace App\Http\Controllers;

use App\Models\Resource;
use App\Models\Work;
use App\Services\WorkTemplateImportService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class WorkTemplateImportController extends Controller
{
    public function generate(Request $request, WorkTemplateImportService $service)
    {
        $mode = $request->input('mode', 'form');

        try {
            if ($mode === 'json') {
                $validated = $request->validate([
                    'mode' => 'required|in:form,json',
                    'json_template' => 'required|string|max:50000',
                ]);

                $decoded = json_decode($validated['json_template'], true);
                if (!is_array($decoded)) {
                    return response()->json(['message' => 'El JSON pegado no es válido.'], 422);
                }

                $template = $service->normalizeTemplate($decoded);
            } else {
                $validated = $request->validate([
                    'mode' => 'required|in:form,json',
                    'category' => 'required|string|max:100',
                    'name' => 'required|string|max:200',
                    'unit' => 'required|string|in:m2,ml,m3,unidad,global',
                    'primary_material' => 'nullable|string|max:200',
                    'quality_tier' => 'nullable|string|in:economico,estandar,reforzado,exterior,terminacion_fina',
                    'variables' => 'nullable|array|max:10',
                    'variables.*' => 'string|regex:/^[a-zA-Z_][a-zA-Z0-9_]*$/',
                    'include' => 'nullable|array|min:1',
                    'include.*' => 'string|in:material,labor,asset,service,extra',
                    'waste_percent' => 'nullable|integer|in:0,5,10,15',
                    'notes' => 'nullable|string|max:1000',
                ]);

                $user = $request->user();
                $currency = $user->profile->currency ?? 'ARS';
                $regionContext = $user->profile->address ?? null;

                $template = $service->generateFromForm($validated, $currency, $regionContext);
            }
        } catch (Throwable $e) {
            Log::warning('Error en WorkTemplateImportController@generate', [
                'mode' => $mode,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => $e->getMessage() ?: 'No se pudo generar la plantilla.',
            ], 422);
        }

        $candidates = Resource::orderBy('name')->get();
        $userId = $request->user()->id;

        $existingByLowerName = $candidates
            ->sortByDesc(fn ($r) => $r->user_id === $userId ? 1 : 0)
            ->keyBy(fn ($r) => mb_strtolower(trim((string) $r->name)));

        $template['items'] = array_map(function ($item) use ($existingByLowerName) {
            $match = $existingByLowerName->get(mb_strtolower(trim($item['name'])));
            $isOwn = $match && $match->user_id !== null;

            return array_merge($item, [
                'existing_resource_id' => $match?->id,
                'existing_is_own' => $isOwn,
                'existing_price' => $match?->unit_value ?? null,
                'resource_action' => $match ? ($isOwn ? 'reuse' : 'clone') : 'create',
            ]);
        }, $template['items']);

        return response()->json(['template' => $template]);
    }

    public function confirm(Request $request, WorkTemplateImportService $service)
    {
        $validated = $request->validate([
            'work.name' => 'required|string|max:200',
            'work.category' => 'nullable|string|max:100',
            'work.unit' => 'required|string|max:30',
            'work.description' => 'nullable|string|max:2000',
            'variables' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.name' => 'nullable|string|max:255',
            'items.*.type' => 'required|string|in:material,labor,asset,service,extra',
            'items.*.use_unit' => 'nullable|string|max:50',
            'items.*.unit_value' => 'nullable|numeric|min:0',
            'items.*.conversion_factor' => 'nullable|numeric|min:0',
            'items.*.formula_expression' => 'nullable|string|max:200',
            'items.*.resource_action' => 'nullable|string|in:reuse,clone,create',
            'items.*.existing_resource_id' => 'nullable|integer',
        ]);

        $filteredItems = array_values(array_filter(
            $validated['items'],
            fn ($row) => trim((string) ($row['name'] ?? '')) !== ''
        ));

        if (empty($filteredItems)) {
            return response()->json([
                'message' => 'Completá al menos un insumo o recurso con nombre.',
            ], 422);
        }

        $user = $request->user();
        $varDefaults = [];
        foreach (($validated['variables'] ?? []) as $var) {
            if (!empty($var['key'])) {
                $varDefaults[(string) $var['key']] = is_numeric($var['default'] ?? null)
                    ? (float) $var['default']
                    : 1.0;
            }
        }
        $varDefaults += ['largo' => 4.0, 'alto' => 2.6, 'espesor' => 0.15, 'columnas' => 2.0, 'vanos' => 0.0];

        try {
            $work = DB::transaction(function () use ($validated, $filteredItems, $user, $service, $varDefaults) {
                $category = trim((string) ($validated['work']['category'] ?? ''));
                $description = trim((string) ($validated['work']['description'] ?? ''));
                $notes = collect([
                    $category !== '' ? "Rubro: {$category}" : null,
                    $description !== '' ? $description : null,
                ])->filter()->implode(' | ');

                $work = Work::create([
                    'user_id' => $user->id,
                    'name' => trim($validated['work']['name']),
                    'calculation_method' => 'intermediate',
                    'reference_unit' => trim($validated['work']['unit']) ?: 'm2',
                    'base_price' => 0,
                    'contingency_percentage' => 0,
                    'profit_margin_percentage' => 0,
                    'notes' => $notes ?: null,
                    'is_template' => true,
                ]);

                $pivotData = [];
                foreach ($filteredItems as $row) {
                    $conversion = (
                        isset($row['conversion_factor'])
                        && is_numeric($row['conversion_factor'])
                        && (float) $row['conversion_factor'] > 0
                    ) ? (float) $row['conversion_factor'] : 1.0;

                    $resource = null;
                    $action = $row['resource_action'] ?? 'create';

                    if ($action === 'reuse' && !empty($row['existing_resource_id'])) {
                        $resource = Resource::find($row['existing_resource_id']);
                    }

                    if (!$resource) {
                        $resource = Resource::create([
                            'user_id' => $user->id,
                            'type' => $row['type'],
                            'name' => trim($row['name']),
                            'use_unit' => trim((string) ($row['use_unit'] ?? 'u')) ?: 'u',
                            'unit_value' => isset($row['unit_value']) && is_numeric($row['unit_value']) ? (float) $row['unit_value'] : 0.0,
                            'conversion_factor' => $conversion,
                        ]);
                    }

                    $expr = trim((string) ($row['formula_expression'] ?? '1'));
                    $quantity = $service->evaluateSafeFormula($expr, $varDefaults) ?? 1.0;
                    if ($quantity <= 0) {
                        $quantity = 1.0;
                    }

                    $pivotData[$resource->id] = [
                        'quantity' => round($quantity, 4),
                        'unit' => trim((string) ($row['use_unit'] ?? 'u')) ?: 'u',
                        'custom_unit_value' => isset($row['unit_value']) && (float) $row['unit_value'] > 0
                            ? (float) $row['unit_value']
                            : null,
                        'allocation_type' => 'direct',
                        'allocation_value' => null,
                        'is_client_provided' => false,
                    ];
                }

                $work->resources()->sync($pivotData);

                return $work;
            });
        } catch (Throwable $e) {
            Log::error('Error en WorkTemplateImportController@confirm', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'No se pudo guardar el trabajo y sus recursos.',
            ], 422);
        }

        return response()->json([
            'message' => 'Trabajo creado con su receta base.',
            'work_id' => $work->id,
        ]);
    }
}
