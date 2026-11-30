<?php

namespace App\Services;

use App\Models\Work;
use Illuminate\Support\Collection;

class BudgetCalculationService
{
    /**
     * Calcula el desglose económico completo de un trabajo específico (Work).
     *
     * @param array<int|string> $excludedResourceIds
     */
    public function calculateWorkCost(Work $work, float $quantity = 1.0, array $excludedResourceIds = []): array
    {
        if (!$work->relationLoaded('resources')) {
            $work->load('resources');
        }

        $excludedSet = array_flip(array_map('intval', $excludedResourceIds));

        $directCosts = 0.0;
        $indirectCosts = 0.0;
        $breakdown = [];

        if ($work->calculation_method === 'simple') {
            $directCosts = (float) ($work->base_price ?? 0);
        } else {
            foreach ($work->resources as $resource) {
                $pivot = $resource->pivot;
                $isExcludedByUser = isset($excludedSet[(int) $resource->id]);

                if ($pivot->is_client_provided || $isExcludedByUser) {
                    $breakdown[] = [
                        'resource_id' => $resource->id,
                        'name' => $resource->name,
                        'type' => $resource->type,
                        'quantity' => (float) ($pivot->quantity ?? 0),
                        'unit_value' => 0.0,
                        'cost' => 0.0,
                        'client_acquired' => true,
                        'note' => 'A cargo del cliente / valor $0',
                    ];
                    continue;
                }

                $unitValue = $pivot->custom_unit_value ?? $resource->unit_value;

                if ($resource->type === 'asset' && $resource->hourly_depreciation_rate > 0) {
                    $unitValue = $resource->hourly_depreciation_rate;
                }

                $resourceCost = 0.0;

                switch ($pivot->allocation_type) {
                    case 'hourly_rate':
                    case 'direct':
                    default:
                        $resourceCost = $pivot->quantity * $unitValue;
                        $directCosts += $resourceCost;
                        break;

                    case 'percentage_share':
                        $resourceCost = ($pivot->allocation_value / 100) * $unitValue;
                        $indirectCosts += $resourceCost;
                        break;

                    case 'fixed_estimate':
                        $resourceCost = (float) $pivot->allocation_value;
                        $indirectCosts += $resourceCost;
                        break;
                }

                $breakdown[] = [
                    'resource_id' => $resource->id,
                    'name' => $resource->name,
                    'type' => $resource->type,
                    'quantity' => (float) ($pivot->quantity ?? 0),
                    'unit_value' => (float) $unitValue,
                    'cost' => round($resourceCost, 2),
                    'client_acquired' => false,
                ];
            }
        }

        $unitSubtotal = $directCosts + $indirectCosts;

        $contingencyAmount = $unitSubtotal * ($work->contingency_percentage / 100);
        $costWithContingency = $unitSubtotal + $contingencyAmount;

        $profitAmount = $costWithContingency * ($work->profit_margin_percentage / 100);

        $unitPrice = round($costWithContingency + $profitAmount, 2);
        $totalPrice = round($unitPrice * $quantity, 2);

        return [
            'work_id' => $work->id,
            'work_name' => $work->name,
            'calculation_method' => $work->calculation_method,
            'quantity' => $quantity,
            'direct_costs' => round($directCosts, 2),
            'indirect_costs' => round($indirectCosts, 2),
            'subtotal_cost' => round($unitSubtotal, 2),
            'contingency_amount' => round($contingencyAmount, 2),
            'profit_amount' => round($profitAmount, 2),
            'unit_price' => $unitPrice,
            'total_price' => $totalPrice,
            'breakdown' => $breakdown,
        ];
    }

    public function calculateBudgetTotals(Collection $items): array
    {
        $subtotalCost = 0.0;
        $contingencyTotal = 0.0;
        $profitTotal = 0.0;
        $grandTotal = 0.0;
        $processedItems = [];

        foreach ($items as $item) {
            /** @var Work $work */
            $work = $item['work'];
            $quantity = $item['quantity'] ?? 1.0;
            $excluded = $item['excluded_resource_ids'] ?? [];

            $calculated = $this->calculateWorkCost($work, $quantity, $excluded);

            $subtotalCost += $calculated['subtotal_cost'] * $quantity;
            $contingencyTotal += $calculated['contingency_amount'] * $quantity;
            $profitTotal += $calculated['profit_amount'] * $quantity;
            $grandTotal += $calculated['total_price'];

            $processedItems[] = $calculated;
        }

        return [
            'subtotal_cost' => round($subtotalCost, 2),
            'contingency_amount' => round($contingencyTotal, 2),
            'profit_amount' => round($profitTotal, 2),
            'total_price' => round($grandTotal, 2),
            'items' => $processedItems,
        ];
    }
}