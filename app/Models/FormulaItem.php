<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FormulaItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'formula_id',
        'resource_id',
        'name',
        'type',
        'quantity',
        'unit',
        'percentage',
        'detail',
        'sort_order',
    ];

    protected $casts = [
        'quantity' => 'decimal:3',
        'percentage' => 'decimal:2',
    ];

    public function formula(): BelongsTo
    {
        return $this->belongsTo(Formula::class);
    }

    public function resource(): BelongsTo
    {
        return $this->belongsTo(Resource::class);
    }
}