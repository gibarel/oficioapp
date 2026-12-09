<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('formulas')) {
            Schema::create('formulas', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->string('title');
                $table->string('type', 30)->default('formula'); // formula | receta | procedimiento
                $table->string('trade', 100)->nullable();
                $table->text('steps')->nullable();
                $table->text('times')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['user_id', 'type']);
            });
        } else {
            Schema::table('formulas', function (Blueprint $table) {
                if (!Schema::hasColumn('formulas', 'times')) {
                    $table->text('times')->nullable()->after('steps');
                }
                if (Schema::hasColumn('formulas', 'ingredients_or_materials')) {
                    $table->dropColumn('ingredients_or_materials');
                }
                if (Schema::hasColumn('formulas', 'work_id')) {
                    $table->dropConstrainedForeignId('work_id');
                }
            });
        }

        Schema::create('formula_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('formula_id')->constrained()->cascadeOnDelete();
            $table->foreignId('resource_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('type', 30)->default('material'); // material | labor | asset | service | extra
            $table->decimal('quantity', 10, 3)->nullable();
            $table->string('unit', 30)->nullable();
            $table->decimal('percentage', 8, 2)->nullable();
            $table->string('detail', 255)->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('formula_work', function (Blueprint $table) {
            $table->id();
            $table->foreignId('formula_id')->constrained()->cascadeOnDelete();
            $table->foreignId('work_id')->constrained()->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['formula_id', 'work_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('formula_work');
        Schema::dropIfExists('formula_items');
        Schema::dropIfExists('formulas');
    }
};