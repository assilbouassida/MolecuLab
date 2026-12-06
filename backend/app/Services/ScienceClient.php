<?php

namespace App\Services;

use App\Exceptions\ScienceServiceException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/** The only point of contact between Laravel and the RDKit service. */
class ScienceClient
{
    /** @return array<string, mixed> */
    public function analyze(string $structure, string $format): array
    {
        return $this->post('/v1/molecules/analyze', ['structure' => $structure, 'format' => $format]);
    }

    /** @return array<string, mixed> */
    public function conformer(string $smiles): array
    {
        return $this->post('/v1/molecules/conformer', ['structure' => $smiles, 'format' => 'smiles']);
    }

    /** @return array<string, mixed> */
    public function predictSolubility(string $smiles): array
    {
        return $this->post('/v1/predictions/solubility', ['structure' => $smiles, 'format' => 'smiles']);
    }

    /**
     * @param  list<string>  $smiles
     * @param  array<string, mixed>  $options
     * @return array<string, mixed>
     */
    public function similarityMatrix(array $smiles, array $options = []): array
    {
        return $this->post('/v1/similarity/matrix', ['smiles' => $smiles, ...$options]);
    }

    /**
     * @param  list<string>  $library
     * @return array<string, mixed>
     */
    public function similaritySearch(string $query, string $format, array $library): array
    {
        return $this->post('/v1/similarity/search', ['query' => $query, 'query_format' => $format, 'library' => $library]);
    }

    /**
     * @param  list<string>  $smiles
     * @return array<string, mixed>
     */
    public function clusterKMeans(array $smiles, int $k): array
    {
        return $this->post('/v1/clustering/kmeans', ['smiles' => $smiles, 'k' => $k]);
    }

    private function post(string $path, array $payload): array
    {
        try {
            $response = Http::baseUrl(config('services.science.url'))
                ->withHeaders(['X-Service-Key' => (string) config('services.science.key')])
                ->timeout((int) config('services.science.timeout'))
                ->acceptJson()
                ->post($path, $payload);
        } catch (ConnectionException) {
            throw new ScienceServiceException('Le service de calcul scientifique est indisponible.', 503);
        }

        if ($response->status() === 422 && is_string($response->json('error'))) {
            throw new ScienceServiceException($response->json('error'), 422, $response->json('problems') ?? []);
        }
        // The service explains why it cannot serve, for instance when no model has been trained.
        if ($response->status() === 503 && is_string($response->json('error'))) {
            throw new ScienceServiceException($response->json('error'), 503);
        }
        if ($response->failed()) {
            throw new ScienceServiceException("Le service de calcul scientifique n'a pas pu traiter la demande.", 503);
        }

        return $response->json();
    }
}
