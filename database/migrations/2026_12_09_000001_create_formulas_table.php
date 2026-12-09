<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('formulas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('work_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->string('type', 30)->default('formula'); // formula | receta | procedimiento
            $table->string('trade', 100)->nullable(); // ej. Bioconstrucción, Electricidad, Pintura
            $table->text('ingredients_or_materials')->nullable(); // proporciones, insumos, materiales o requisitos
            $table->text('steps')->nullable(); // procedimiento paso a paso
            $table->text('notes')->nullable(); // notas, precauciones, tiempos de fragüe, seguridad
            $table->timestamps();

            $table->index(['user_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('formulas');
    }
};