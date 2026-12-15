<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Auth;

class Resource extends Model
{
    use HasFactory;

    protected $fillable = [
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
        'is_sponsored',
    ];

    protected $casts = [
        'unit_value' => 'decimal:2',
        'conversion_factor' => 'decimal:4',
        'acquisition_cost' => 'decimal:2',
        'hourly_depreciation_rate' => 'decimal:2',
        'is_sponsored' => 'boolean',
    ];

    /**
     * Filtra los recursos del usuario y, según su configuración, los globales del sistema.
     */
    protected static function booted(): void
    {
        static::addGlobalScope('available_for_user', function (Builder $builder) {
            /** @var \App\Models\User|null $user */
            $user = Auth::user();

            if ($user) {
                $showGlobal = $user->profile ? (bool) $user->profile->show_global_data : true;

                $builder->where(function (Builder $query) use ($user, $showGlobal) {
                    $query->where('user_id', $user->id);
                    if ($showGlobal) {
                        $query->orWhereNull('user_id');
                    }
                });
            } else {
                $builder->whereNull('user_id');
            }
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function aliases(): HasMany
    {
        return $this->hasMany(ResourceAlias::class);
    }

    public function works(): BelongsToMany
    {
        return $this->belongsToMany(Work::class, 'work_resource')
            ->withPivot([
                'quantity',
                'custom_unit_value',
                'allocation_type',
                'allocation_value',
                'is_client_provided',
            ])
            ->withTimestamps();
    }

    /**
     * Calcula y actualiza la tasa de depreciación por hora para bienes/herramientas propias.
     */
    public function calculateDepreciationRate(): ?float
    {
        if ($this->type !== 'asset' || !$this->acquisition_cost || !$this->useful_life_months || !$this->estimated_monthly_use_hours) {
            return null;
        }

        $totalHours = $this->useful_life_months * $this->estimated_monthly_use_hours;

        return $totalHours > 0 ? round($this->acquisition_cost / $totalHours, 2) : 0.00;
    }
}