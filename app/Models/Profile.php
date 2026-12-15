<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Profile extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'business_name',
        'business_address',
        'trade_category',
        'hourly_rate_reference',
        'currency',
        'logo_path',
        'show_global_data',
        'default_budget_conditions',
    ];

    protected $casts = [
        'hourly_rate_reference' => 'decimal:2',
        'show_global_data' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}