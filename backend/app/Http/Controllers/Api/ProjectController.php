<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MoleculeResource;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Molecule;
use App\Models\Project;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class ProjectController extends Controller
{
    public function index(Laboratory $laboratory): JsonResponse
    {
        $projects = $laboratory->projects()->with('creator')->withCount('molecules')->latest()->get();

        return response()->json(['data' => $projects->map($this->present(...))]);
    }

    public function store(Request $request, Laboratory $laboratory): JsonResponse
    {
        Gate::authorize('contribute', $laboratory);
        $project = $laboratory->projects()->create([...$request->validate($this->rules()), 'created_by' => $request->user()->id]);
        ActivityLog::record($laboratory, 'created', $project, "Projet {$project->name} créé");

        return response()->json(['data' => $this->present($this->reload($project))], 201);
    }

    public function show(Request $request, Laboratory $laboratory, Project $project): JsonResponse
    {
        $project = $this->reload($project);
        $molecules = $project->molecules()->orderBy('name')->get();
        $molecules->each(fn (Molecule $m) => $m->offsetUnset('conformer'));

        return response()->json(['data' => [
            ...$this->present($project),
            'molecules' => MoleculeResource::collection($molecules)->resolve($request),
            'permissions' => [
                'update' => $request->user()->can('update', $project),
                'delete' => $request->user()->can('delete', $project),
            ],
        ]]);
    }

    public function update(Request $request, Laboratory $laboratory, Project $project): JsonResponse
    {
        Gate::authorize('update', $project);
        $project->update($request->validate($this->rules()));
        ActivityLog::record($laboratory, 'updated', $project, "Projet {$project->name} mis à jour");

        return response()->json(['data' => $this->present($this->reload($project))]);
    }

    public function destroy(Laboratory $laboratory, Project $project): JsonResponse
    {
        Gate::authorize('delete', $project);
        ActivityLog::record($laboratory, 'archived', $project, "Projet {$project->name} archivé");
        $project->delete();

        return response()->json(null, 204);
    }

    public function attach(Laboratory $laboratory, int|string $project, int|string $molecule): JsonResponse
    {
        [$project, $molecule] = $this->resolve($laboratory, $project, $molecule);
        $project->molecules()->syncWithoutDetaching([$molecule->id]);
        ActivityLog::record($laboratory, 'linked', $project, "{$molecule->name} : ajout au projet {$project->name}");

        return response()->json(null, 204);
    }

    public function detach(Laboratory $laboratory, int|string $project, int|string $molecule): JsonResponse
    {
        [$project, $molecule] = $this->resolve($laboratory, $project, $molecule);
        $project->molecules()->detach($molecule->id);
        ActivityLog::record($laboratory, 'unlinked', $project, "{$molecule->name} : retrait du projet {$project->name}");

        return response()->json(null, 204);
    }

    /**
     * Both identifiers are looked up inside the current laboratory, so records cannot be linked across laboratories.
     *
     * @return array{Project, Molecule}
     */
    private function resolve(Laboratory $laboratory, int|string $project, int|string $molecule): array
    {
        $project = $laboratory->projects()->findOrFail($project);
        $molecule = $laboratory->molecules()->findOrFail($molecule);
        Gate::authorize('update', $project);

        return [$project, $molecule];
    }

    private function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:5000'],
            'status' => ['required', Rule::in(Project::STATUSES)],
        ];
    }

    private function reload(Project $project): Project
    {
        return $project->load('creator')->loadCount('molecules');
    }

    private function present(Project $project): array
    {
        return [
            ...$project->only(['id', 'name', 'description', 'status', 'created_at', 'updated_at']),
            'molecules_count' => $project->molecules_count,
            'created_by' => $project->creator?->only(['id', 'name']),
        ];
    }
}
