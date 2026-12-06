<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Measurement;
use App\Models\Molecule;
use App\Models\Project;
use App\Models\Report;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Nothing is destroyed from the interface: "deleting" archives, and archived records can be restored here. */
class ArchiveController extends Controller
{
    private const TYPES = [
        'molecules' => Molecule::class,
        'projects' => Project::class,
        'reports' => Report::class,
        'measurements' => Measurement::class,
    ];

    public function index(Request $request, Laboratory $laboratory): JsonResponse
    {
        $items = collect();
        foreach (self::TYPES as $type => $class) {
            $query = $class::onlyTrashed()->where('laboratory_id', $laboratory->id);
            if ($type === 'measurements') {
                $query->with(['molecule' => fn ($q) => $q->withTrashed()->select('id', 'name')]);
            }
            foreach ($query->get() as $record) {
                $items->push([
                    'type' => $type,
                    'id' => $record->id,
                    'label' => $this->label($type, $record),
                    'archived_at' => $record->deleted_at,
                    'can_restore' => $request->user()->can('delete', $record),
                ]);
            }
        }

        return response()->json(['data' => $items->sortByDesc('archived_at')->values()]);
    }

    public function restore(Request $request, Laboratory $laboratory, string $type, int $id): JsonResponse
    {
        abort_unless(isset(self::TYPES[$type]), 404, 'Introuvable.');
        $record = self::TYPES[$type]::onlyTrashed()->where('laboratory_id', $laboratory->id)->findOrFail($id);
        Gate::authorize('delete', $record);

        if ($record instanceof Measurement && Molecule::onlyTrashed()->whereKey($record->molecule_id)->exists()) {
            abort(422, 'Restaurez d\'abord la molécule de cette mesure.');
        }
        $record->restore();
        ActivityLog::record($laboratory, 'restored', $record, "{$this->label($type, $record)} restauré depuis les archives");

        return response()->json(null, 204);
    }

    private function label(string $type, $record): string
    {
        return match ($type) {
            'molecules' => "Molécule {$record->name}",
            'projects' => "Projet {$record->name}",
            'reports' => "Rapport {$record->title}",
            'measurements' => "Mesure « {$record->property} » de ".($record->molecule->name ?? 'molécule inconnue'),
        };
    }
}
