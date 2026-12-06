<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MoleculeResource;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Molecule;
use App\Services\MoleculeRegistry;
use App\Services\ScienceClient;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MoleculeController extends Controller
{
    private const SORTABLE = ['name', 'created_at', 'molecular_weight', 'logp', 'tpsa'];

    public function index(Request $request, Laboratory $laboratory)
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:200'],
            'project_id' => ['nullable', 'integer'],
            'mw_min' => ['nullable', 'numeric'],
            'mw_max' => ['nullable', 'numeric'],
            'logp_min' => ['nullable', 'numeric'],
            'logp_max' => ['nullable', 'numeric'],
            'sort' => ['nullable', Rule::in(self::SORTABLE)],
            'direction' => ['nullable', 'in:asc,desc'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $laboratory->molecules()->getQuery()
            ->when($filters['search'] ?? null, function (Builder $query, string $term) {
                $like = '%'.addcslashes($term, '%_\\').'%';
                $query->where(fn (Builder $q) => $q->where('name', 'like', $like)
                    ->orWhere('molecular_formula', 'like', $like)
                    ->orWhere('canonical_smiles', 'like', $like)
                    ->orWhere('inchikey', 'like', $like));
            })
            ->when($filters['project_id'] ?? null, fn (Builder $q, $id) => $q->whereHas('projects', fn ($p) => $p->where('projects.id', $id)));

        foreach (['mw' => 'molecular_weight', 'logp' => 'logp'] as $prefix => $column) {
            if (isset($filters["{$prefix}_min"])) {
                $query->where($column, '>=', $filters["{$prefix}_min"]);
            }
            if (isset($filters["{$prefix}_max"])) {
                $query->where($column, '<=', $filters["{$prefix}_max"]);
            }
        }

        $page = $query->orderBy($filters['sort'] ?? 'created_at', $filters['direction'] ?? 'desc')
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 24)
            ->withQueryString();
        $page->getCollection()->each(fn (Molecule $m) => $m->offsetUnset('conformer'));

        return MoleculeResource::collection($page);
    }

    public function store(Request $request, Laboratory $laboratory, MoleculeRegistry $registry): JsonResponse
    {
        Gate::authorize('contribute', $laboratory);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'structure' => ['required', 'string', 'max:100000'],
            'format' => ['required', 'in:smiles,molfile'],
        ]);

        $molecule = $registry->register($laboratory, $request->user()->id, $data);

        return $this->detail($molecule)->response()->setStatusCode(201);
    }

    public function show(Laboratory $laboratory, Molecule $molecule): MoleculeResource
    {
        return $this->detail($molecule);
    }

    public function update(Request $request, Laboratory $laboratory, Molecule $molecule, MoleculeRegistry $registry): MoleculeResource
    {
        Gate::authorize('update', $molecule);
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'structure' => ['sometimes', 'required', 'string', 'max:100000'],
            'format' => ['required_with:structure', 'in:smiles,molfile'],
        ]);

        return $this->detail($registry->update($laboratory, $molecule, $request->user()->id, $data));
    }

    public function destroy(Laboratory $laboratory, Molecule $molecule): JsonResponse
    {
        Gate::authorize('delete', $molecule);
        ActivityLog::record($laboratory, 'archived', $molecule, "Molécule {$molecule->name} archivée");
        $molecule->delete();

        return response()->json(null, 204);
    }

    /** Generated once per structure and cached; a structure change clears it. */
    public function conformer(Laboratory $laboratory, Molecule $molecule, ScienceClient $science): JsonResponse
    {
        if ($molecule->conformer === null) {
            $molecule->timestamps = false;
            $molecule->update(['conformer' => $science->conformer($molecule->canonical_smiles)]);
        }

        return response()->json(['data' => $molecule->conformer]);
    }

    /** Computed on request and never stored, so it cannot be mistaken for a property of the record. */
    public function solubility(Laboratory $laboratory, Molecule $molecule, ScienceClient $science): JsonResponse
    {
        return response()->json(['data' => $science->predictSolubility($molecule->canonical_smiles)]);
    }

    public function export(Laboratory $laboratory): StreamedResponse
    {
        $columns = ['id', 'name', 'canonical_smiles', 'inchikey', ...Molecule::DESCRIPTORS, 'formal_charge', 'rdkit_version'];

        return response()->streamDownload(function () use ($laboratory, $columns) {
            $out = fopen('php://output', 'w');
            // Byte order mark, so spreadsheet programs read accented text correctly.
            fwrite($out, "\u{FEFF}");
            fputcsv($out, array_map(
                fn (string $c) => in_array($c, Molecule::DESCRIPTORS, true) ? "{$c} (calculé)" : $c,
                $columns,
            ), escape: '');
            $laboratory->molecules()->orderBy('id')->chunk(500, function ($molecules) use ($out, $columns) {
                foreach ($molecules as $molecule) {
                    $row = array_map(fn (string $c) => $molecule->{$c}, $columns);
                    // Stop spreadsheet programs from running user text as a formula.
                    if (preg_match('/^[=+\-@\t\r]/', (string) $row[1])) {
                        $row[1] = "'".$row[1];
                    }
                    fputcsv($out, $row, escape: '');
                }
            });
            fclose($out);
        }, "moleculab-lab-{$laboratory->id}-molecules.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function detail(Molecule $molecule): MoleculeResource
    {
        $molecule->refresh()->load(['creator', 'projects', 'measurements.creator', 'revisions.creator']);

        return new MoleculeResource($molecule);
    }
}
