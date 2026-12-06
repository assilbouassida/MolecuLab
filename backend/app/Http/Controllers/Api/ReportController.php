<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Molecule;
use App\Models\Report;
use App\Services\ScienceClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ReportController extends Controller
{
    public function index(Laboratory $laboratory): JsonResponse
    {
        $reports = $laboratory->reports()->with(['creator', 'project'])->latest()->latest('id')->get();

        return response()->json(['data' => $reports->map($this->summary(...))]);
    }

    public function store(Request $request, Laboratory $laboratory, ScienceClient $science): JsonResponse
    {
        Gate::authorize('contribute', $laboratory);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'objective' => ['nullable', 'string', 'max:5000'],
            'conclusions' => ['nullable', 'string', 'max:10000'],
            'project_id' => ['nullable', 'integer'],
            'molecule_ids' => ['required', 'array', 'min:1', 'max:20'],
            'molecule_ids.*' => ['integer', 'distinct'],
        ]);

        $project = isset($data['project_id']) ? $laboratory->projects()->find($data['project_id']) : null;
        abort_if(isset($data['project_id']) && ! $project, 422, "Ce projet n'appartient pas à ce laboratoire.");

        $molecules = StructureController::selection($laboratory, $data['molecule_ids']);
        $molecules->each->load('measurements.creator');

        $report = $laboratory->reports()->create([
            'title' => $data['title'],
            'objective' => $data['objective'] ?? null,
            'conclusions' => $data['conclusions'] ?? null,
            'project_id' => $project?->id,
            'created_by' => $request->user()->id,
            'snapshot' => [
                'generated_at' => now()->toIso8601String(),
                'laboratory' => $laboratory->name,
                'project' => $project?->name,
                'author' => $request->user()->name,
                'molecules' => $molecules->map($this->freeze(...))->all(),
                'similarity' => $molecules->count() > 1
                    ? $science->similarityMatrix($molecules->pluck('canonical_smiles')->all())
                    : null,
            ],
        ]);
        ActivityLog::record($laboratory, 'created', $report, "Rapport {$report->title} créé");

        return response()->json(['data' => $this->full($request, $report->load(['creator', 'project']))], 201);
    }

    public function show(Request $request, Laboratory $laboratory, Report $report): JsonResponse
    {
        return response()->json(['data' => $this->full($request, $report->load(['creator', 'project']))]);
    }

    public function destroy(Laboratory $laboratory, Report $report): JsonResponse
    {
        Gate::authorize('delete', $report);
        ActivityLog::record($laboratory, 'archived', $report, "Rapport {$report->title} archivé");
        $report->delete();

        return response()->json(null, 204);
    }

    private function freeze(Molecule $molecule): array
    {
        return [
            ...$molecule->only([
                'id', 'name', 'canonical_smiles', 'inchikey', 'svg', 'formal_charge',
                'stereochemistry', 'warnings', 'rdkit_version',
            ]),
            'descriptors' => $molecule->descriptorValues(),
            'measurements' => $molecule->measurements->map(fn ($m) => [
                ...$m->only(['property', 'value', 'unit', 'method', 'conditions', 'reference']),
                'measured_on' => $m->measured_on->format('Y-m-d'),
                'recorded_by' => $m->creator?->name,
            ])->all(),
        ];
    }

    private function summary(Report $report): array
    {
        return [
            ...$report->only(['id', 'title', 'created_at']),
            'project' => $report->project?->only(['id', 'name']),
            'created_by' => $report->creator?->only(['id', 'name']),
            'molecules_count' => count($report->snapshot['molecules']),
        ];
    }

    private function full(Request $request, Report $report): array
    {
        return [
            ...$this->summary($report),
            ...$report->only(['objective', 'conclusions', 'snapshot']),
            'permissions' => ['delete' => $request->user()->can('delete', $report)],
        ];
    }
}
