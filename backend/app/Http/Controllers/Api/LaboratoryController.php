<?php

namespace App\Http\Controllers\Api;

use App\Enums\LabRole;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Measurement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class LaboratoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $memberships = $request->user()->memberships()
            ->whereHas('laboratory')
            ->with(['laboratory' => fn ($query) => $query->withCount(['molecules', 'projects', 'memberships'])])
            ->get();

        return response()->json([
            'data' => $memberships->map(fn ($m) => $this->present($m->laboratory, $m->role))->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules());

        $laboratory = DB::transaction(function () use ($data, $request) {
            $laboratory = Laboratory::create($data);
            $laboratory->memberships()->create(['user_id' => $request->user()->id, 'role' => LabRole::Owner]);
            ActivityLog::record($laboratory, 'created', $laboratory, "Laboratoire {$laboratory->name} créé");

            return $laboratory;
        });

        return response()->json(['data' => $this->present($laboratory->loadCount(['molecules', 'projects', 'memberships']), LabRole::Owner)], 201);
    }

    public function show(Request $request, Laboratory $laboratory): JsonResponse
    {
        $laboratory->loadCount(['molecules', 'projects', 'memberships']);

        return response()->json(['data' => $this->present($laboratory, $request->user()->roleIn($laboratory->id))]);
    }

    public function update(Request $request, Laboratory $laboratory): JsonResponse
    {
        Gate::authorize('update', $laboratory);
        $laboratory->update($request->validate($this->rules()));
        ActivityLog::record($laboratory, 'updated', $laboratory, 'Informations du laboratoire mises à jour');

        return $this->show($request, $laboratory);
    }

    public function destroy(Request $request, Laboratory $laboratory): JsonResponse
    {
        Gate::authorize('delete', $laboratory);
        $request->validate(['confirm_name' => ['required', 'in:'.$laboratory->name]], [
            'confirm_name.in' => 'Saisissez exactement le nom du laboratoire pour confirmer l\'archivage.',
        ]);
        $laboratory->delete();

        return response()->json(null, 204);
    }

    /** Laboratories the person owns and archived. */
    public function archived(Request $request): JsonResponse
    {
        $ids = $request->user()->memberships()->where('role', LabRole::Owner)->pluck('laboratory_id');

        return response()->json(['data' => Laboratory::onlyTrashed()->whereIn('id', $ids)->orderByDesc('deleted_at')
            ->get(['id', 'name', 'deleted_at'])->map(fn ($l) => ['id' => $l->id, 'name' => $l->name, 'archived_at' => $l->deleted_at])]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        $laboratory = Laboratory::onlyTrashed()->findOrFail($id);
        abort_unless($request->user()->can('delete', $laboratory), 404, 'Introuvable.');
        $laboratory->restore();
        ActivityLog::record($laboratory, 'restored', $laboratory, "Laboratoire {$laboratory->name} restauré");

        return response()->json(['data' => $this->present($laboratory->loadCount(['molecules', 'projects', 'memberships']), LabRole::Owner)]);
    }

    public function dashboard(Laboratory $laboratory): JsonResponse
    {
        $weights = $laboratory->molecules()->pluck('molecular_weight');
        $bins = [[0, 100], [100, 200], [200, 300], [300, 400], [400, 500], [500, null]];

        return response()->json(['data' => [
            'counts' => [
                'molecules' => $weights->count(),
                'projects' => $laboratory->projects()->count(),
                'active_projects' => $laboratory->projects()->where('status', 'active')->count(),
                'measurements' => Measurement::where('laboratory_id', $laboratory->id)->count(),
                'reports' => $laboratory->reports()->count(),
                'members' => $laboratory->memberships()->count(),
                'without_measurements' => $laboratory->molecules()->doesntHave('measurements')->count(),
                'without_project' => $laboratory->molecules()->doesntHave('projects')->count(),
            ],
            'latest_molecules' => $laboratory->molecules()->latest()->limit(6)
                ->get(['id', 'name', 'molecular_formula', 'molecular_weight', 'svg']),
            'molecular_weight_distribution' => array_map(fn (array $bin) => [
                'range' => $bin[1] === null ? "≥{$bin[0]}" : "{$bin[0]}–{$bin[1]}",
                'count' => $weights->filter(fn ($w) => $w >= $bin[0] && ($bin[1] === null || $w < $bin[1]))->count(),
            ], $bins),
            'property_space' => $laboratory->molecules()->latest()->limit(500)
                ->get(['id', 'name', 'molecular_weight', 'logp']),
            'recent_activity' => $laboratory->activityLogs()->with('user:id,name')->latest('id')->limit(12)->get()
                ->map(fn (ActivityLog $log) => [
                    'id' => $log->id,
                    'user' => $log->user?->name,
                    'description' => $log->description,
                    'created_at' => $log->created_at,
                ]),
        ]]);
    }

    private function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:2000'],
        ];
    }

    private function present(Laboratory $laboratory, LabRole $role): array
    {
        return [
            ...$laboratory->only(['id', 'name', 'description', 'created_at']),
            'role' => $role->value,
            'molecules_count' => $laboratory->molecules_count,
            'projects_count' => $laboratory->projects_count,
            'members_count' => $laboratory->memberships_count,
        ];
    }
}
