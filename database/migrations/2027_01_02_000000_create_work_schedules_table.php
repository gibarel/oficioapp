<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('budget_id')->constrained()->cascadeOnDelete();
            $table->foreignId('budget_item_id')->nullable()->constrained()->nullOnDelete();
            $table->date('date');
            $table->enum('status', ['planned', 'done', 'postponed', 'cancelled'])->default('planned');
            $table->string('delay_reason', 50)->nullable(); // clima | falta_material | cliente | imprevisto | otro
            $table->text('notes')->nullable();
            $table->date('rescheduled_to')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'date']);
            $table->index(['budget_id', 'date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_schedules');
    }
};
