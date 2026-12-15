<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    public function edit(Request $request): Response
    {
        $user = $request->user()->load('profile');

        return Inertia::render('Profile/Edit', [
            'profile' => $user->profile,
        ]);
    }

    public function updateBusiness(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'business_name' => 'nullable|string|max:255',
            'business_address' => 'nullable|string|max:255',
            'trade_category' => 'nullable|string|max:100',
            'hourly_rate_reference' => 'nullable|numeric|min:0',
            'currency' => 'required|string|size:3',
            'locale' => 'required|string|in:es,pt,en',
            'phone' => 'nullable|string|max:50',
            'show_global_data' => 'required|boolean',
            'default_budget_conditions' => 'nullable|string|max:2000',
            'logo' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:2048',
            'remove_logo' => 'nullable|boolean',
        ]);

        $user = $request->user();

        $user->update([
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?? null,
            'locale' => $validated['locale'],
        ]);

        $profileData = [
            'business_name' => $validated['business_name'] ?? null,
            'business_address' => $validated['business_address'] ?? null,
            'trade_category' => $validated['trade_category'] ?? null,
            'hourly_rate_reference' => $validated['hourly_rate_reference'] ?? 0,
            'currency' => $validated['currency'],
            'show_global_data' => (bool) $validated['show_global_data'],
            'default_budget_conditions' => $validated['default_budget_conditions'] ?? null,
        ];

        if (!empty($validated['remove_logo']) && $user->profile && $user->profile->logo_path) {
            Storage::disk('public')->delete($user->profile->logo_path);
            $profileData['logo_path'] = null;
        }

        if ($request->hasFile('logo')) {
            if ($user->profile && $user->profile->logo_path) {
                Storage::disk('public')->delete($user->profile->logo_path);
            }
            $profileData['logo_path'] = $request->file('logo')->store('logos', 'public');
        }

        $user->profile()->updateOrCreate(
            ['user_id' => $user->id],
            $profileData
        );

        return back()->with('success', 'Configuración guardada correctamente.');
    }
}