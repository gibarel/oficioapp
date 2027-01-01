<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class WorkTemplateImportService
{
    public function generateFromForm(
        array $form,
        string $currency = 'ARS',
        ?string $regionContext = null,
        array $profileContext = []
    ): array {
        $apiKey = config('services.gemini.api_key') ?? env('GEMINI_API_KEY');
        if (!$apiKey) {
            throw new RuntimeException('Falta configurar GEMINI_API_KEY en el servidor.');
        }

        $model = config('services.gemini.model') ?? env('GEMINI_MODEL', 'gemini-2.5-flash');
        $variables = array_values(array_unique(array_map('trim', $form['variables'] ?? ['largo', 'alto'])));
        $include = $form['include'] ?? ['material', 'labor', 'asset'];
        $wastePct = (int) ($form['waste_percent'] ?? 5);

        $systemPrompt = <<<PROMPT
Sos un asistente técnico multirrubro para OficioApp.
OficioApp cubre cualquier oficio o reparación (construcción, plomería, electricidad, reparación de artefactos y electrodomésticos, herrería, carpintería, climatización, jardinería, limpieza técnica, informática, etc.), tanto para profesionales como para usuarios particulares.
Tu tarea es generar una plantilla base de TRABAJO (NO un presupuesto cerrado) en JSON estrictamente válido, adaptada al rubro y al contexto del pedido.
No inventes precios finales: si no conocés el precio unitario, usá 0.
Regla crítica de ítems: generá SIEMPRE un insumo, repuesto, hora de mano de obra o herramienta por renglón. NUNCA combines dos materiales o repuestos distintos en un mismo ítem (por ejemplo, separá "Paja" y "Estiércol / bosta", o "Cable 2.5mm" y "Cinta aisladora", en objetos distintos con su unidad y fórmula).
Usá SOLO las variables permitidas en "formula_expression": [%s].
Operadores permitidos en fórmulas: +, -, *, /, paréntesis y números. Nada de funciones ni código.
Aplicá un desperdicio o merma orientativa del %d%% únicamente en los ítems donde corresponda (por ejemplo, materiales a granel o cortes); en repuestos exactos, mano de obra o herramientas usá 0%% o fórmula directa.
PROMPT;

        $systemPrompt = sprintf($systemPrompt, implode(', ', $variables), $wastePct);

        $profileTrades = array_values(array_filter(array_map(
            fn ($t) => trim((string) $t),
            $profileContext['trades'] ?? []
        )));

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
            'perfil_usuario' => [
                'rubros_habituales' => $profileTrades,
                'tarifa_horaria_referencia' => $profileContext['hourly_rate'] ?? null,
                'usa_datos_globales' => (bool) ($profileContext['show_global_data'] ?? true),
            ],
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
                'use_unit' => trim((string) ($row['use_unit'] ?? 'u')) ?: 'u',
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

    public function evaluateSafeFormula(string $expr, array $vars): ?float
    {
        $expr = trim($expr);
        if ($expr === '' || strlen($expr) > 200) {
            return null;
        }

        if (!preg_match('/^[0-9a-zA-Z_+\-*\/().\s]+$/', $expr)) {
            return null;
        }

        $replaced = preg_replace_callback('/[a-zA-Z_][a-zA-Z0-9_]*/', function ($m) use ($vars) {
            $key = $m[0];
            if (!array_key_exists($key, $vars)) {
                return 'NAN';
            }
            return (string) (float) $vars[$key];
        }, $expr);

        if (str_contains($replaced, 'NAN')) {
            return null;
        }

        $tokens = $this->tokenizeMath($replaced);
        if ($tokens === null) {
            return null;
        }

        $pos = 0;
        $value = $this->parseAddSub($tokens, $pos);
        if ($value === null || $pos !== count($tokens) || !is_finite($value)) {
            return null;
        }

        return $value;
    }

    private function tokenizeMath(string $expr): ?array
    {
        $tokens = [];
        $len = strlen($expr);
        $i = 0;

        while ($i < $len) {
            $ch = $expr[$i];
            if (ctype_space($ch)) {
                $i++;
                continue;
            }
            if (ctype_digit($ch) || $ch === '.') {
                $start = $i;
                while ($i < $len && (ctype_digit($expr[$i]) || $expr[$i] === '.')) {
                    $i++;
                }
                $num = substr($expr, $start, $i - $start);
                if (!is_numeric($num)) {
                    return null;
                }
                $tokens[] = ['type' => 'num', 'value' => (float) $num];
                continue;
            }
            if (in_array($ch, ['+', '-', '*', '/', '(', ')'], true)) {
                $tokens[] = ['type' => 'op', 'value' => $ch];
                $i++;
                continue;
            }
            return null;
        }

        return $tokens;
    }

    private function parseAddSub(array $tokens, int &$pos): ?float
    {
        $left = $this->parseMulDiv($tokens, $pos);
        if ($left === null) {
            return null;
        }

        while ($pos < count($tokens) && in_array($tokens[$pos]['value'], ['+', '-'], true)) {
            $op = $tokens[$pos]['value'];
            $pos++;
            $right = $this->parseMulDiv($tokens, $pos);
            if ($right === null) {
                return null;
            }
            $left = $op === '+' ? $left + $right : $left - $right;
        }

        return $left;
    }

    private function parseMulDiv(array $tokens, int &$pos): ?float
    {
        $left = $this->parseUnary($tokens, $pos);
        if ($left === null) {
            return null;
        }

        while ($pos < count($tokens) && in_array($tokens[$pos]['value'], ['*', '/'], true)) {
            $op = $tokens[$pos]['value'];
            $pos++;
            $right = $this->parseUnary($tokens, $pos);
            if ($right === null) {
                return null;
            }
            if ($op === '/') {
                if ($right == 0.0) {
                    return null;
                }
                $left /= $right;
            } else {
                $left *= $right;
            }
        }

        return $left;
    }

    private function parseUnary(array $tokens, int &$pos): ?float
    {
        if ($pos < count($tokens) && in_array($tokens[$pos]['value'], ['+', '-'], true)) {
            $op = $tokens[$pos]['value'];
            $pos++;
            $val = $this->parseUnary($tokens, $pos);
            if ($val === null) {
                return null;
            }
            return $op === '-' ? -$val : $val;
        }

        return $this->parsePrimary($tokens, $pos);
    }

    private function parsePrimary(array $tokens, int &$pos): ?float
    {
        if ($pos >= count($tokens)) {
            return null;
        }

        $tok = $tokens[$pos];
        if ($tok['type'] === 'num') {
            $pos++;
            return $tok['value'];
        }

        if ($tok['value'] === '(') {
            $pos++;
            $val = $this->parseAddSub($tokens, $pos);
            if ($val === null || $pos >= count($tokens) || $tokens[$pos]['value'] !== ')') {
                return null;
            }
            $pos++;
            return $val;
        }

        return null;
    }
}
