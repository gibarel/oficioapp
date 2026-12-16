<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use ZipArchive;

class PriceListImportService
{
    private string $apiKey;
    private array $candidateModels;

    public function __construct()
    {
        $this->apiKey = (string) config('services.gemini.key', env('GEMINI_API_KEY', ''));
        $primary = (string) config('services.gemini.model', env('GEMINI_MODEL', 'gemini-3.5-flash-lite'));

        $this->candidateModels = array_values(array_unique(array_filter([
            $primary,
            'gemini-3.5-flash-lite',
            'gemini-2.5-flash-lite',
        ])));
    }

    public function extractFromSpreadsheet(UploadedFile $file, string $currency = 'ARS'): array
    {
        $rawText = $this->spreadsheetToText($file);

        if (trim($rawText) === '') {
            throw new RuntimeException('No se pudieron leer filas con datos en la planilla.');
        }

        $prompt = "Extrae y normaliza la lista de insumos, materiales, herramientas o servicios desde estos datos tabulares.\n"
            . "Moneda esperada por defecto si no se indica otra: {$currency}.\n"
            . "Clasifica cada ítem en uno de estos tipos: material, labor, asset, service, extra.\n"
            . "Ignorá filas vacías, encabezados repetidos o subtotales que no sean un ítem.\n\n"
            . "Datos:\n{$rawText}";

        return $this->callGeminiStructured([['text' => $prompt]], useWebSearch: false);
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

        return $this->callGeminiStructured($parts, useWebSearch: false);
    }

    public function searchWebPrices(string $query, string $currency = 'ARS', ?string $regionContext = null): array
    {
        $regionLine = $regionContext ? "Contexto geográfico/región del usuario: {$regionContext}.\n" : '';

        $prompt = "Buscá en la web precios de referencia actuales para: {$query}.\n"
            . $regionLine
            . "Moneda deseada: {$currency}.\n"
            . "Devolvé los productos, materiales o herramientas encontrados con un precio unitario numérico estimado/observado, unidad, proveedor o fuente y notas breves sobre si es precio minorista, pack o referencia.";

        return $this->callGeminiStructured(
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

        // Lector nativo de .xlsx mediante ZipArchive + SimpleXML
        if ($extension === 'xlsx' && class_exists(ZipArchive::class)) {
            $extracted = $this->readXlsxWithZip($path);
            if ($extracted !== '') {
                return $extracted;
            }
        }

        $content = (string) file_get_contents($path);
        $clean = preg_replace('/[^\P{C}\n\t]+/u', ' ', $content) ?? '';
        $lines = preg_split('/\r\n|\r|\n/', $clean) ?: [];
        $nonEmpty = array_filter(array_map('trim', $lines), fn ($l) => strlen($l) > 2);

        return implode("\n", array_slice(array_values($nonEmpty), 0, 300));
    }

    private function readXlsxWithZip(string $path): string
    {
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            return '';
        }

        $sharedStrings = [];
        $sharedXml = $zip->getFromName('xl/sharedStrings.xml');
        if ($sharedXml !== false) {
            $xml = @simplexml_load_string($sharedXml);
            if ($xml !== false) {
                foreach ($xml->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string) $si->t;
                    } else {
                        $text = '';
                        foreach ($si->r as $run) {
                            $text .= (string) $run->t;
                        }
                        $sharedStrings[] = $text;
                    }
                }
            }
        }

        $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
        $zip->close();

        if ($sheetXml === false) {
            return '';
        }

        $sheet = @simplexml_load_string($sheetXml);
        if ($sheet === false || !isset($sheet->sheetData->row)) {
            return '';
        }

        $rows = [];
        $count = 0;
        foreach ($sheet->sheetData->row as $row) {
            if ($count >= 400) {
                break;
            }
            $cells = [];
            foreach ($row->c as $c) {
                $type = (string) $c['t'];
                $val = (string) $c->v;
                if ($type === 's' && isset($sharedStrings[(int) $val])) {
                    $cells[] = trim($sharedStrings[(int) $val]);
                } elseif ($type === 'inlineStr' && isset($c->is->t)) {
                    $cells[] = trim((string) $c->is->t);
                } else {
                    $cells[] = trim($val);
                }
            }
            if (implode('', $cells) !== '') {
                $rows[] = implode(' | ', $cells);
                $count++;
            }
        }

        return implode("\n", $rows);
    }

    private function callGeminiStructured(array $parts, bool $useWebSearch = false): array
    {
        if ($this->apiKey === '') {
            throw new RuntimeException('No está configurada la API key de Gemini.');
        }

        $payload = [
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => $parts,
                ],
            ],
            'generationConfig' => [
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
            ],
        ];

        if ($useWebSearch) {
            $payload['tools'] = [
                ['google_search' => (object) []],
            ];
        }

        $lastStatus = null;
        $lastBody = '';
        $response = null;

        foreach ($this->candidateModels as $model) {
            $url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$this->apiKey}";
            $attempt = Http::timeout(60)->post($url, $payload);

            if ($attempt->successful()) {
                $response = $attempt;
                break;
            }

            $lastStatus = $attempt->status();
            $lastBody = $attempt->body();

            // Si es sobrecarga temporal (503) o límite en este modelo (429), probar el siguiente modelo
            if (in_array($lastStatus, [429, 503], true)) {
                usleep(400000); // 400ms
                continue;
            }

            break;
        }

        if ($response === null) {
            if ($lastStatus === 503) {
                throw new RuntimeException('Los servidores de Gemini están con alta demanda temporal. Probá nuevamente en unos segundos.');
            }
            if ($lastStatus === 429) {
                if ($useWebSearch) {
                    throw new RuntimeException('Se alcanzó el límite de cuota para búsqueda web en tu plan actual de Gemini API. Podés importar desde Excel/CSV o PDF, o revisar tu cuota en Google AI Studio.');
                }
                throw new RuntimeException('Se alcanzó el límite temporal de solicitudes de Gemini API. Esperá un momento y volvé a intentar.');
            }
            throw new RuntimeException('Error al consultar Gemini: ' . $lastBody);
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
