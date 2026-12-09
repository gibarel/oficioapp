<?php

namespace App\Http\Controllers;

use App\Models\Formula;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class FormulaController extends Controller
{
    public function index(Request $request): Response
    {
        $formulas = Formula::where('user_id', $request->user()->id)
            ->latest()
            ->get();

        $works = $request->user()
            ->works()
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('Formulas/Index', [
            'formulas' => $formulas,
            'works' => $works,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'type' => 'required|in:formula,receta,procedimiento',
            'trade' => 'nullable|string|max:100',
            'work_id' => 'nullable|integer',
            'ingredients_or_materials' => 'nullable|string',
            'steps' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $workId = null;
        if (!empty($validated['work_id'])) {
            $workId = $request->user()->works()->where('id', $validated['work_id'])->value('id');
        }

        Formula::create([
            'user_id' => $request->user()->id,
            'work_id' => $workId,
            'title' => $validated['title'],
            'type' => $validated['type'],
            'trade' => $validated['trade'] ?? null,
            'ingredients_or_materials' => $validated['ingredients_or_materials'] ?? null,
            'steps' => $validated['steps'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        return back()->with('success', 'Registro guardado correctamente.');
    }

    public function update(Request $request, Formula $formula)
    {
        if ($formula->user_id !== $request->user()->id) {
            abort(403, 'No autorizado.');
        }

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'type' => 'required|in:formula,receta,procedimiento',
            'trade' => 'nullable|string|max:100',
            'work_id' => 'nullable|integer',
            'ingredients_or_materials' => 'nullable|string',
            'steps' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $workId = null;
        if (!empty($validated['work_id'])) {
            $workId = $request->user()->works()->where('id', $validated['work_id'])->value('id');
        }

        $formula->update([
            'work_id' => $workId,
            'title' => $validated['title'],
            'type' => $validated['type'],
            'trade' => $validated['trade'] ?? null,
            'ingredients_or_materials' => $validated['ingredients_or_materials'] ?? null,
            'steps' => $validated['steps'] ?? null,
            'notes' => $validated['notes'] ?? null,
        ]);

        return back()->with('success', 'Registro actualizado correctamente.');
    }

    public function destroy(Request $request, Formula $formula)
    {
        if ($formula->user_id !== $request->user()->id) {
            abort(403, 'No autorizado.');
        }

        $formula->delete();

        return back()->with('success', 'Registro eliminado.');
    }
}