<?php

namespace App\Http\Controllers;

use App\Models\Resource;
use App\Services\PriceListImportService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class PriceListImportController extends Controller
{
    public function extract(Request $request, PriceListImportService $importer)
    {
        $validated = $request->validate([
            'source_type' => 'required|string|in:spreadsheet,pdf,web_search',
            'file' => 'nullable|file|max:10240',
            'query' => 'nullable|string|max:1000',
        ]);

        if ($validated['source_type'] === 'spreadsheet') {
            $request->validate(['file' => 'required|file|mimes:csv,txt,xlsx,xls|max:10240']);
        } elseif ($validated['source_type'] === 'pdf') {
            $request->validate(['file' => 'required|file|mimes:pdf|max:10240']);
        } else {
            $request->validate(['query' => 'required|string|min:2|max:1000']);
        }

        $user = $request->user();
        $currency = $user->profile->currency ?? 'ARS';
        $regionContext = $user->profile->address ?? null;

        try {
            if ($validated['source_type'] === 'spreadsheet') {
                $result = $importer->extractFromSpreadsheet($request->file('file'), $currency);
            } elseif ($validated['source_type'] === 'pdf') {
                $result = $importer->extractFromPdf($request->file('file'), $currency);
            } else {
                $result = $importer->searchWebPrices($validated['query'], $currency, $regionContext);
            }
        } catch (Throwable $e) {
            Log::warning('Error en PriceListImportController@extract', [
                'source_type' => $validated['source_type'],
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => $e->getMessage() ?: 'No se pudieron extraer los ítems.',
            ], 422);
        }

        // Respetar el scope available_for_user del modelo Resource
        $candidates = Resource::where(function ($q) use ($user) {
            $q->where('user_id', $user->id)->orWhereNull('user_id');
        })->get();

        // Priorizar recurso propio del usuario si existe, o caer al global
        $existingByLowerName = $candidates
            ->sortByDesc(fn ($r) => $r->user_id === $user->id ? 1 : 0)
            ->keyBy(fn ($r) => mb_strtolower(trim((string) $r->name)));

        $enrichedItems = array_map(function ($item) use ($existingByLowerName, $currency) {
            $match = $existingByLowerName->get(mb_strtolower(trim($item['name'])));
            $isOwn = $match && $match->user_id !== null;
            $unit = trim((string) ($item['use_unit'] ?? $item['unit'] ?? 'u.')) ?: 'u.';
            $price = is_numeric($item['unit_value'] ?? $item['price'] ?? null)
                ? round((float) ($item['unit_value'] ?? $item['price']), 2)
                : 0.0;

            return array_merge($item, [
                'unit' => $unit,
                'price' => $price,
                'use_unit' => $unit,
                'unit_value' => $price,
                'selected' => true,
                'currency' => $item['currency'] ?: $currency,
                'existing_resource_id' => $match?->id,
                'existing_is_own' => $isOwn,
                'existing_price' => $match?->unit_value ?? null,
                'action' => $isOwn ? 'update' : 'create',
            ]);
        }, $result['items']);

        return response()->json([
            'items' => $enrichedItems,
            'sources' => $result['sources'] ?? [],
        ]);
    }

    public function confirm(Request $request)
    {
        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.name' => 'required|string|max:255',
            'items.*.type' => 'required|string|in:material,labor,asset,service,extra',
            'items.*.use_unit' => 'required|string|max:50',
            'items.*.unit_value' => 'required|numeric|min:0',
            'items.*.purchase_unit' => 'nullable|string|max:50',
            'items.*.conversion_factor' => 'nullable|numeric|min:0',
            'items.*.acquisition_cost' => 'nullable|numeric|min:0',
            'items.*.useful_life_months' => 'nullable|integer|min:1',
            'items.*.estimated_monthly_use_hours' => 'nullable|integer|min:1',
            'items.*.action' => 'nullable|string|in:create,update',
            'items.*.existing_resource_id' => 'nullable|integer',
        ]);

        $user = $request->user();
        $created = 0;
        $updated = 0;

        try {
            DB::transaction(function () use ($validated, $user, &$created, &$updated) {
                foreach ($validated['items'] as $row) {
                    $conversionFactor = (
                        isset($row['conversion_factor'])
                        && is_numeric($row['conversion_factor'])
                        && (float) $row['conversion_factor'] > 0
                    )
                        ? (float) $row['conversion_factor']
                        : 1.0;

                    $attributes = [
                        'type' => $row['type'],
                        'name' => trim($row['name']),
                        'use_unit' => trim($row['use_unit']) ?: 'u.',
                        'unit_value' => (float) $row['unit_value'],
                        'purchase_unit' => $row['purchase_unit'] ?? null,
                        'conversion_factor' => $conversionFactor,
                        'acquisition_cost' => $row['acquisition_cost'] ?? null,
                        'useful_life_months' => $row['useful_life_months'] ?? null,
                        'estimated_monthly_use_hours' => $row['estimated_monthly_use_hours'] ?? null,
                    ];

                    if (($row['action'] ?? 'create') === 'update' && !empty($row['existing_resource_id'])) {
                        $existing = Resource::where('user_id', $user->id)
                            ->where('id', $row['existing_resource_id'])
                            ->first();

                        if ($existing) {
                            $existing->fill($attributes);
                            $existing->user_id = $user->id;
                            $existing->hourly_depreciation_rate = $existing->type === 'asset'
                                ? $existing->calculateDepreciationRate()
                                : null;
                            $existing->save();
                            $updated++;
                            continue;
                        }
                    }

                    $newResource = new Resource($attributes);
                    $newResource->user_id = $user->id;
                    $newResource->hourly_depreciation_rate = $newResource->type === 'asset'
                        ? $newResource->calculateDepreciationRate()
                        : null;
                    $newResource->save();
                    $created++;
                }
            });
        } catch (Throwable $e) {
            Log::error('Error en PriceListImportController@confirm', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'No se pudieron guardar los insumos en la base de datos.',
            ], 422);
        }

        return response()->json([
            'message' => "Importación completada: {$created} creados, {$updated} actualizados.",
            'created' => $created,
            'updated' => $updated,
        ]);
    }
}