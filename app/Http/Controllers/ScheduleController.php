<?php

namespace App\Http\Controllers;

use App\Models\Budget;
use App\Models\WorkSchedule;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ScheduleController extends Controller
{
    public function index(Request $request): Response
    {
        $month = $request->input('month', now()->format('Y-m'));
        $start = Carbon::createFromFormat('Y-m', $month)->startOfMonth()->subDays(7);
        $end = Carbon::createFromFormat('Y-m', $month)->endOfMonth()->addDays(7);

        $schedules = WorkSchedule::where('user_id', $request->user()->id)
            ->with(['budget:id,budget_number,client_name,status'])
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('date')
            ->get();


        $today = now()->toDateString();
        $weekEnd = now()->endOfWeek()->toDateString();

        $summary = [
            'today' => WorkSchedule::where('user_id', $request->user()->id)
                ->where('date', $today)
                ->where('status', 'planned')
                ->count(),
            'this_week' => WorkSchedule::where('user_id', $request->user()->id)
                ->whereBetween('date', [$today, $weekEnd])
                ->where('status', 'planned')
                ->count(),
            'postponed' => WorkSchedule::where('user_id', $request->user()->id)
                ->where('status', 'postponed')
                ->count(),
        ];

        $budgets = $request->user()
            ->budgets()
            ->select('id', 'budget_number', 'client_name', 'status')
            ->latest()
            ->get();


        return Inertia::render('Calendar/Index', [
            'month' => $month,
            'schedules' => $schedules,
            'summary' => $summary,
            'budgets' => $budgets,
        ]);
    }

    public function store(Request $request, Budget $budget)
    {
        abort_if($budget->user_id !== $request->user()->id, 403);

        $validated = $request->validate([
            'dates' => 'required|array|min:1',
            'dates.*' => 'required|date',
            'budget_item_id' => 'nullable|integer|exists:budget_items,id',
            'notes' => 'nullable|string|max:1000',
        ]);

        $created = [];
        foreach (array_unique($validated['dates']) as $date) {
            $created[] = WorkSchedule::create([
                'user_id' => $request->user()->id,
                'budget_id' => $budget->id,
                'budget_item_id' => $validated['budget_item_id'] ?? null,
                'date' => $date,
                'status' => 'planned',
                'notes' => $validated['notes'] ?? null,
            ]);
        }

        return response()->json([
            'message' => count($created) === 1
                ? 'Jornada agregada al calendario.'
                : 'Jornadas agregadas al calendario.',
            'schedules' => $created,
        ]);
    }

    public function update(Request $request, WorkSchedule $schedule)
    {
        abort_if($schedule->user_id !== $request->user()->id, 403);

        $validated = $request->validate([
            'date' => 'nullable|date',
            'status' => 'required|in:planned,done,postponed,cancelled',
            'delay_reason' => 'nullable|string|in:clima,falta_material,cliente,imprevisto,otro',
            'notes' => 'nullable|string|max:1000',
            'rescheduled_to' => 'nullable|date',
        ]);

        $schedule->update([
            'date' => $validated['date'] ?? $schedule->date,
            'status' => $validated['status'],
            'delay_reason' => $validated['status'] === 'postponed' ? ($validated['delay_reason'] ?? 'otro') : null,
            'notes' => $validated['notes'] ?? $schedule->notes,
            'rescheduled_to' => $validated['status'] === 'postponed' ? ($validated['rescheduled_to'] ?? null) : null,
        ]);

        // Si se pospuso y se indicó una nueva fecha, creamos la jornada reprogramada automáticamente
        if ($validated['status'] === 'postponed' && !empty($validated['rescheduled_to'])) {
            WorkSchedule::firstOrCreate(
                [
                    'user_id' => $schedule->user_id,
                    'budget_id' => $schedule->budget_id,
                    'budget_item_id' => $schedule->budget_item_id,
                    'date' => $validated['rescheduled_to'],
                ],
                [
                    'status' => 'planned',
                    'notes' => 'Reprogramada desde ' . $schedule->date->format('d/m/Y')
                        . ($schedule->delay_reason ? " ({$schedule->delay_reason})" : ''),
                ]
            );
        }

        return response()->json([
            'message' => 'Jornada actualizada.',
            'schedule' => $schedule->fresh(),
        ]);
    }

    public function destroy(Request $request, WorkSchedule $schedule)
    {
        abort_if($schedule->user_id !== $request->user()->id, 403);

        $schedule->delete();

        return response()->json([
            'message' => 'Jornada eliminada.',
        ]);
    }
}
