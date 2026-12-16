<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class PriceListImportService
{
    private string $apiKey;
    private string $model;

    public function __construct()
    {
        $this->apiKey = (string) config('services.gemini.key', env('GEMINI_API_KEY', ''));
        $this->model = (string) config('services.gemini.model', env('GEMINI_MODEL', 'gemini-2.5-flash'));
    }

    public function extractFromSpreadsheet(UploadedFile $file, string $currency = 'ARS'): array
    {
        $rawText = $this->spreadsheetToText($file);

        $prompt = "Extrae y normaliza la lista de insumos, materiales, herramientas o servicios desde estos datos tabulares.\n"
            . "Moneda esperada por defecto si no se indica otra: {$currency}.\n"
            . "Clasifica cada ítem en uno de estos tipos: material, labor, asset, service, extra.\n"
            . "Ignorá filas vacías, encabezados repetidos o subtotales que no sean un ítem.\n\n"
            . "Datos:\n{$rawText}";

        return $this->callGeminiStructured($prompt);
    }

    public function extractFromPdf(UploadedFile $file, string $currency = 'ARS'): array
    {
        $base64Pdf = base64_encode(file_get_contents($file->getRealPath()));
        $mimeType = $file->getMimeType() ?: 'application/pdf';

        $prompt = "Analizá este documento PDF de lista de precios o catálogo y extraé todos los insumos, materiales, herramientas o servicios con su precio unitario.\n"
            . "Moneda esperada por defecto si no se indica otra: {$currency}.\n"
            . "Clasifica cada ítem en: material, labor, asset, service, extra.";

        $parts = [
            ['text' => $prompt],
            [
                'inline_data' => [
                    'mime_type' => $mimeType,
                    'data' => $base64Pdf,
                ],
            ],
        ];

        return $this->callGeminiStructuredWithParts($parts);
    }

    public function searchWebPrices(string $query, string $currency = 'ARS', ?string $regionContext = null): array
    {
        $regionLine = $regionContext ? "Contexto geográfico/región del usuario: {$regionContext}.\n" : '';

        $prompt = "Buscá en la web precios de referencia actuales para: {$query}.\n"
            . $regionLine
            . "Moneda deseada: {$currency}.\n"
            . "Devolvé los productos, materiales o herramientas encontrados con un precio unitario numérico estimado/observado, unidad, proveedor o fuente y notas breves sobre si es precio minorista, pack o referencia.";

        return $this->callGeminiStructuredWithParts(
            [['text' => $prompt]],
            useWebSearch: true
        );
    }

    private function spreadsheetToText(UploadedFile $file): string
    {
        $extension = strtolower($file->getClientOriginalExtension());
        $path = $file->getRealPath();

        if ($extension === 'csv' || $extension === 'txt') {
            $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
            return implode("\n", array_slice($lines, 0, 400));
        }

        // Si tenés PhpSpreadsheet instalado, descomentalo; si no, lee como texto delimitado básico
        if (class_exists(\PhpOffice\PhpSpreadsheet\IOFactory::class)) {
            $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($path);
            $sheet = $spreadsheet->getActiveSheet();
            $rows = [];
            foreach ($sheet->getRowIterator(1, 400) as $row) {
                $cells = [];
                foreach ($row->getCellIterator() as $cell) {
                    $cells[] = trim((string) $cell->getFormattedValue());
                }
                if (implode('', $cells) !== '') {
                    $rows[] = implode(' | ', $cells);
                }
            }
            return implode("\n", $rows);
        }

        $content = (string) file_get_contents($path);
        $clean = preg_replace('/[^\P{C}\n\t]+/u', ' ', $content) ?? '';
        $lines = preg_split('/\r\n|\r|\n/', $clean) ?: [];
        $nonEmpty = array_filter(array_map('trim', $lines), fn ($l) => strlen($l) > 2);

        return implode("\n", array_slice(array_values($nonEmpty), 0, 300));
    }

    private function callGeminiStructured(string $prompt): array
    {
        return $this->callGeminiStructuredWithParts([['text' => $prompt]], useWebSearch: false);
    }

    private function callGeminiStructuredWithParts(array $parts, bool $useWebSearch = false): array
    {
        if ($this->apiKey === '') {
            throw new RuntimeException('No está configurada la API key de Gemini.');
        }

        $url = "https://generativelanguage.googleapis.com/v1beta/models/{$this->model}:generateContent?key={$this->apiKey}";

        $generationConfig = [
            'responseMimeType' => 'application/json',
            'responseSchema' => [
                'type' => 'OBJECT',
                'properties' => [
                    'items' => [
                        'type' => 'ARRAY',
                        'items' => [
                            'type' => 'OBJECT',
                            'properties' => [
                                'name' => ['type' => 'STRING'],
                                'type' => [
                                    'type' => 'STRING',
                                    'enum' => ['material', 'labor', 'asset', 'service', 'extra'],
                                ],
                                'unit' => ['type' => 'STRING'],
                                'price' => ['type' => 'NUMBER'],
                                'currency' => ['type' => 'STRING'],
                                'source' => ['type' => 'STRING'],
                                'notes' => ['type' => 'STRING'],
                            ],
                            'required' => ['name', 'type', 'unit', 'price'],
                        ],
                    ],
                ],
                'required' => ['items'],
            ],
        ];

        $payload = [
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => $parts,
                ],
            ],
            'generationConfig' => $generationConfig,
        ];

        if ($useWebSearch) {
            $payload['tools'] = [
                ['google_search' => (object) []],
            ];
        }

        $response = Http::timeout(60)->post($url, $payload);

        if ($response->failed()) {
            throw new RuntimeException('Error al consultar Gemini: ' . $response->body());
        }

        $candidateParts = $response->json('candidates.0.content.parts', []);
        $jsonText = '';
        foreach ($candidateParts as $part) {
            if (!empty($part['text'])) {
                $jsonText .= $part['text'];
            }
        }

        $decoded = json_decode($jsonText, true);
        if (!is_array($decoded) || !isset($decoded['items']) || !is_array($decoded['items'])) {
            throw new RuntimeException('Gemini no devolvió un listado JSON válido.');
        }

        $sources = [];
        $chunks = $response->json('candidates.0.groundingMetadata.groundingChunks', []);
        foreach ($chunks as $chunk) {
            $uri = $chunk['web']['uri'] ?? null;
            $title = $chunk['web']['title'] ?? $uri;
            if ($uri) {
                $sources[] = ['title' => $title, 'url' => $uri];
            }
        }

        return [
            'items' => array_values(array_map(function ($row) {
                return [
                    'name' => trim((string) ($row['name'] ?? '')),
                    'type' => in_array($row['type'] ?? '', ['material', 'labor', 'asset', 'service', 'extra'], true)
                        ? $row['type']
                        : 'material',
                    'unit' => trim((string) ($row['unit'] ?? 'u.')) ?: 'u.',
                    'price' => is_numeric($row['price'] ?? null) ? round((float) $row['price'], 2) : 0.0,
                    'currency' => trim((string) ($row['currency'] ?? '')),
                    'source' => trim((string) ($row['source'] ?? '')),
                    'notes' => trim((string) ($row['notes'] ?? '')),
                ];
            }, array_filter($decoded['items'], fn ($r) => !empty(trim((string) ($r['name'] ?? '')))))),
            'sources' => $sources,
        ];
    }
}
