<?php

namespace App\Http\Controllers;

use App\Models\Formula;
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

        $user = $request->user();
        $candidates = Resource::where(function ($q) use ($user) {
            $q->where('user_id', $user->id)->orWhereNull('user_id');
        })->get();

        $existingByLowerName = $candidates
            ->sortByDesc(fn ($r) => $r->user_id === $user->id ? 1 : 0)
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
            'work.category' => 'required|string|max:100',
            'work.unit' => 'required|string|max:30',
            'work.description' => 'nullable|string|max:2000',
            'variables' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.name' => 'required|string|max:255',
            'items.*.type' => 'required|string|in:material,labor,asset,service,extra',
            'items.*.use_unit' => 'required|string|max:50',
            'items.*.unit_value' => 'required|numeric|min:0',
            'items.*.conversion_factor' => 'nullable|numeric|min:0',
            'items.*.formula_expression' => 'required|string|max:200',
            'items.*.resource_action' => 'nullable|string|in:reuse,clone,create',
            'items.*.existing_resource_id' => 'nullable|integer',
        ]);

        $user = $request->user();
        $varKeys = collect($validated['variables'] ?? [])->pluck('key')->filter()->values()->all();

        try {
            $work = DB::transaction(function () use ($validated, $user, $service, $varKeys) {
                $work = Work::create([
                    'user_id' => $user->id,
                    'name' => trim($validated['work']['name']),
                    'category' => trim($validated['work']['category']),
                    'unit' => trim($validated['work']['unit']),
                    'description' => trim((string) ($validated['work']['description'] ?? '')),
                    'variables_schema' => $validated['variables'] ?? [],
                ]);

                foreach ($validated['items'] as $row) {
                    $conversion = (
                        isset($row['conversion_factor'])
                        && is_numeric($row['conversion_factor'])
                        && (float) $row['conversion_factor'] > 0
                    ) ? (float) $row['conversion_factor'] : 1.0;

                    $resource = null;
                    $action = $row['resource_action'] ?? 'create';

                    if ($action === 'reuse' && !empty($row['existing_resource_id'])) {
                        $resource = Resource::where('id', $row['existing_resource_id'])
                            ->where(function ($q) use ($user) {
                                $q->where('user_id', $user->id)->orWhereNull('user_id');
                            })
                            ->first();
                    }

                    if (!$resource) {
                        $resource = Resource::create([
                            'user_id' => $user->id,
                            'type' => $row['type'],
                            'name' => trim($row['name']),
                            'use_unit' => trim($row['use_unit']) ?: 'u.',
                            'unit_value' => (float) $row['unit_value'],
                            'conversion_factor' => $conversion,
                        ]);
                    }

                    $expr = trim($row['formula_expression']);
                    if (!$service->isSafeFormula($expr, $varKeys)) {
                        $expr = '1';
                    }

                    Formula::create([
                        'work_id' => $work->id,
                        'resource_id' => $resource->id,
                        'expression' => $expr,
                    ]);
                }

                return $work;
            });
        } catch (Throwable $e) {
            Log::error('Error en WorkTemplateImportController@confirm', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'No se pudo guardar el trabajo y su fórmula.',
            ], 422);
        }

        return response()->json([
            'message' => 'Trabajo creado con su receta base.',
            'work_id' => $work->id,
        ]);
    }
}
