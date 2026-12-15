<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            if (!Schema::hasColumn('profiles', 'business_address')) {
                $table->string('business_address')->nullable()->after('business_name');
            }
            if (!Schema::hasColumn('profiles', 'show_global_data')) {
                $table->boolean('show_global_data')->default(true)->after('logo_path');
            }
            if (!Schema::hasColumn('profiles', 'default_budget_conditions')) {
                $table->text('default_budget_conditions')->nullable()->after('show_global_data');
            }
        });
    }

    public function down(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->dropColumn([
                'business_address',
                'show_global_data',
                'default_budget_conditions',
            ]);
        });
    }
};