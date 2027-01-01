<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class WorkTemplateImportService
{
    public function generateFromForm(array $form, string $currency = 'ARS', ?string $regionContext = null): array
    {
        $apiKey = config('services.gemini.api_key') ?? env('GEMINI_API_KEY');
        if (!$apiKey) {
            throw new RuntimeException('Falta configurar GEMINI_API_KEY en el servidor.');
        }

        $model = config('services.gemini.model') ?? env('GEMINI_MODEL', 'gemini-2.5-flash');
        $variables = array_values(array_unique(array_map('trim', $form['variables'] ?? ['largo', 'alto'])));
        $include = $form['include'] ?? ['material', 'labor', 'asset'];
        $wastePct = (int) ($form['waste_percent'] ?? 5);

        $systemPrompt = <<<PROMPT
Sos un asistente técnico de construcción para OficioApp.
Tu tarea es generar una plantilla base de TRABAJO (NO un presupuesto cerrado) en JSON estrictamente válido.
No inventes precios finales: si no conocés el precio unitario, usá 0.
Usá SOLO las variables permitidas en "formula_expression": [%s].
Operadores permitidos en fórmulas: +, -, *, /, paréntesis y números. Nada de funciones ni código.
Aplicá un desperdicio orientativo del %d%% en materiales cuando corresponda.
PROMPT;

        $systemPrompt = sprintf($systemPrompt, implode(', ', $variables), $wastePct);

        $userPrompt = json_encode([
            'rubro' => $form['category'],
            'nombre_trabajo' => $form['name'],
            'unidad_principal' => $form['unit'],
            'material_principal' => $form['primary_material'] ?? null,
            'exigencia' => $form['quality_tier'] ?? 'estandar',
            'variables_permitidas' => $variables,
            'incluir_tipos' => $include,
            'observaciones' => $form['notes'] ?? null,
            'moneda_referencia' => $currency,
            'region' => $regionContext,
            'schema_esperado' => [
                'work' => [
                    'name' => 'string',
                    'category' => 'string',
                    'unit' => 'm2|ml|m3|unidad|global',
                    'description' => 'string',
                ],
                'variables' => [
                    ['key' => 'largo', 'label' => 'Largo (m)', 'default' => 4.0],
                ],
                'items' => [
                    [
                        'name' => 'string',
                        'type' => 'material|labor|asset|service|extra',
                        'use_unit' => 'string',
                        'unit_value' => 0,
                        'conversion_factor' => 1.0,
                        'formula_expression' => 'largo * alto * 16',
                        'notes' => 'string',
                    ],
                ],
            ],
        ], JSON_UNESCAPED_UNICODE);

        $url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}";

        $attempts = 0;
        $maxAttempts = 2;
        $response = null;

        while ($attempts < $maxAttempts) {
            $attempts++;
            $response = Http::timeout(45)->post($url, [
                'system_instruction' => [
                    'parts' => [['text' => $systemPrompt]],
                ],
                'contents' => [
                    ['role' => 'user', 'parts' => [['text' => $userPrompt]]],
                ],
                'generationConfig' => [
                    'responseMimeType' => 'application/json',
                    'temperature' => 0.2,
                ],
            ]);

            if ($response->successful()) {
                break;
            }

            if (in_array($response->status(), [429, 503], true) && $attempts < $maxAttempts) {
                sleep(2);
                continue;
            }

            Log::warning('Error en WorkTemplateImportService@generateFromForm', [
                'status' => $response->status(),
                'body' => mb_substr($response->body(), 0, 500),
            ]);

            if (in_array($response->status(), [429, 503], true)) {
                throw new RuntimeException('Los servidores de Gemini están con alta demanda temporal. Probá nuevamente en unos segundos.');
            }

            throw new RuntimeException('No se pudo generar la plantilla con IA.');
        }

        $rawText = data_get($response->json(), 'candidates.0.content.parts.0.text', '');
        $decoded = json_decode($rawText, true);

        if (!is_array($decoded)) {
            throw new RuntimeException('La IA devolvió un JSON inválido.');
        }

        return $this->normalizeTemplate($decoded, $variables);
    }

    public function normalizeTemplate(array $payload, array $allowedVariables = []): array
    {
        $work = $payload['work'] ?? [];
        $variables = is_array($payload['variables'] ?? null) ? $payload['variables'] : [];

        $varKeys = collect($variables)
            ->pluck('key')
            ->filter()
            ->map(fn ($k) => trim((string) $k))
            ->values()
            ->all();

        $whitelist = array_values(array_unique(array_merge($allowedVariables, $varKeys)));

        $items = [];
        foreach (($payload['items'] ?? []) as $row) {
            if (!is_array($row) || empty($row['name'])) {
                continue;
            }

            $type = in_array($row['type'] ?? '', ['material', 'labor', 'asset', 'service', 'extra'], true)
                ? $row['type']
                : 'material';

            $expr = trim((string) ($row['formula_expression'] ?? '1'));
            if (!$this->isSafeFormula($expr, $whitelist)) {
                $expr = '1';
            }

            $conversion = (isset($row['conversion_factor']) && is_numeric($row['conversion_factor']) && (float) $row['conversion_factor'] > 0)
                ? (float) $row['conversion_factor']
                : 1.0;

            $items[] = [
                'name' => trim((string) $row['name']),
                'type' => $type,
                'use_unit' => trim((string) ($row['use_unit'] ?? 'u.')) ?: 'u.',
                'unit_value' => is_numeric($row['unit_value'] ?? null) ? max(0, (float) $row['unit_value']) : 0.0,
                'conversion_factor' => $conversion,
                'formula_expression' => $expr,
                'notes' => isset($row['notes']) ? trim((string) $row['notes']) : '',
                'selected' => true,
            ];
        }

        if (empty($items)) {
            throw new RuntimeException('La plantilla no contiene ítems válidos.');
        }

        return [
            'work' => [
                'name' => trim((string) ($work['name'] ?? 'Trabajo importado')),
                'category' => trim((string) ($work['category'] ?? 'General')),
                'unit' => trim((string) ($work['unit'] ?? 'm2')),
                'description' => trim((string) ($work['description'] ?? '')),
            ],
            'variables' => $variables,
            'items' => $items,
        ];
    }

    public function isSafeFormula(string $expr, array $allowedVars): bool
    {
        if ($expr === '' || strlen($expr) > 200) {
            return false;
        }

        // Solo números, operadores aritméticos básicos, paréntesis, puntos, espacios y letras/guiones bajos
        if (!preg_match('/^[0-9a-zA-Z_+\-*\/().\s]+$/', $expr)) {
            return false;
        }

        preg_match_all('/[a-zA-Z_][a-zA-Z0-9_]*/', $expr, $matches);
        foreach ($matches[0] ?? [] as $token) {
            if (!in_array($token, $allowedVars, true)) {
                return false;
            }
        }

        return true;
    }
}
