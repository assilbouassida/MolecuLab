<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MoleculeResource;
use App\Models\Laboratory;
use App\Models\Molecule;
use App\Services\ScienceClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class StructureController extends Controller
{
    public function __construct(private readonly ScienceClient $science) {}

    /** Validate and describe a structure without saving it. */
    public function analyze(Request $request, Laboratory $laboratory): JsonResponse
    {
        $data = $request->validate($this->structureRules());

        return response()->json(['data' => $this->science->analyze($data['structure'], $data['format'])]);
    }

    public function search(Request $request, Laboratory $laboratory): JsonResponse
    {
        $data = $request->validate([
            ...$this->structureRules(),
            'threshold' => ['nullable', 'numeric', 'between:0,1'],
        ]);

        $total = $laboratory->molecules()->count();
        abort_if($total > 5000, 422, 'La recherche par similarité accepte au maximum 5000 molécules.');

        $library = $laboratory->molecules()->orderBy('id')->get(['id', 'canonical_smiles']);
        $result = $this->science->similaritySearch($data['structure'], $data['format'], $library->pluck('canonical_smiles')->all());

        $hits = $library->pluck('id')->combine($result['scores'])
            ->filter(fn ($score) => $score >= ($data['threshold'] ?? 0.3))
            ->sortDesc()
            ->take(50);
        $molecules = $laboratory->molecules()->whereIn('id', $hits->keys())->get()->keyBy('id');

        return response()->json(['data' => [
            'query_smiles' => $result['query_smiles'],
            'parameters' => $result['parameters'],
            'searched' => $total,
            'hits' => $hits->map(fn ($score, $id) => [
                'similarity' => $score,
                'molecule' => $molecules[$id]->only(['id', 'name', 'canonical_smiles', 'molecular_formula', 'molecular_weight', 'svg']),
            ])->values(),
        ]]);
    }

    /** Group the laboratory's molecules by structural similarity (K-Means on Morgan fingerprints). */
    public function cluster(Request $request, Laboratory $laboratory): JsonResponse
    {
        $data = $request->validate(['k' => ['required', 'integer', 'between:2,12']]);

        $total = $laboratory->molecules()->count();
        abort_if($total < 4, 422, 'Il faut au moins 4 molécules pour les regrouper.');
        abort_if($total > 2000, 422, 'Le regroupement accepte au maximum 2000 molécules.');
        abort_if($data['k'] >= $total, 422, 'Le nombre de groupes doit être inférieur au nombre de molécules.');

        $molecules = $laboratory->molecules()->orderBy('id')->get(['id', 'name', 'canonical_smiles', 'molecular_formula', 'molecular_weight', 'svg']);
        $result = $this->science->clusterKMeans($molecules->pluck('canonical_smiles')->all(), $data['k']);

        $groups = collect($result['labels'])
            ->map(fn ($label, $index) => ['label' => $label, 'molecule' => $molecules[$index]])
            ->groupBy('label')
            ->sortByDesc(fn ($items) => $items->count())
            ->values()
            ->map(fn ($items, $position) => [
                'number' => $position + 1,
                'size' => $items->count(),
                'representative_id' => $molecules[$result['representatives'][(string) $items->first()['label']]]->id,
                'molecules' => $items->pluck('molecule')->map->only(['id', 'name', 'molecular_formula', 'molecular_weight', 'svg'])->values(),
            ]);

        return response()->json(['data' => [
            'groups' => $groups,
            'silhouette' => $result['silhouette'],
            'parameters' => $result['parameters'],
            'total' => $total,
        ]]);
    }

    public function compare(Request $request, Laboratory $laboratory): JsonResponse
    {
        $data = $request->validate([
            'molecule_ids' => ['required', 'array', 'min:2', 'max:10'],
            'molecule_ids.*' => ['integer', 'distinct'],
            'radius' => ['nullable', 'integer', 'between:1,4'],
            'n_bits' => ['nullable', 'integer', 'in:1024,2048,4096'],
            'use_chirality' => ['nullable', 'boolean'],
        ]);

        $molecules = self::selection($laboratory, $data['molecule_ids']);
        $options = collect($data)->only(['radius', 'n_bits', 'use_chirality'])->filter(fn ($v) => $v !== null)->all();

        return response()->json(['data' => [
            'molecules' => MoleculeResource::collection($molecules)->resolve($request),
            'similarity' => $this->science->similarityMatrix($molecules->pluck('canonical_smiles')->all(), $options),
        ]]);
    }

    /**
     * Load molecules in the requested order, refusing identifiers from outside this laboratory.
     *
     * @param  list<int>  $ids
     * @return Collection<int, Molecule>
     */
    public static function selection(Laboratory $laboratory, array $ids)
    {
        $found = $laboratory->molecules()->whereIn('id', $ids)->get()->keyBy('id');
        abort_if($found->count() !== count($ids), 422, "Une ou plusieurs molécules n'appartiennent pas à ce laboratoire.");

        return collect($ids)->map(function ($id) use ($found) {
            $molecule = $found[(int) $id];
            $molecule->offsetUnset('conformer');

            return $molecule;
        });
    }

    private function structureRules(): array
    {
        return [
            'structure' => ['required', 'string', 'max:100000'],
            'format' => ['required', 'in:smiles,molfile'],
        ];
    }
}
