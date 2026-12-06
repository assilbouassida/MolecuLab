<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Measurement;
use App\Models\Molecule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class MeasurementController extends Controller
{
    public function store(Request $request, Laboratory $laboratory, Molecule $molecule): JsonResponse
    {
        Gate::authorize('contribute', $laboratory);
        $data = $request->validate([
            'property' => ['required', 'string', 'max:100'],
            'value' => ['required', 'numeric'],
            'unit' => ['required', 'string', 'max:40'],
            'method' => ['required', 'string', 'max:150'],
            'conditions' => ['nullable', 'string', 'max:255'],
            'reference' => ['nullable', 'string', 'max:255'],
            // Dates are compared in UTC, while the user's calendar may already be a day ahead.
            'measured_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:tomorrow'],
        ]);

        $measurement = $molecule->measurements()->create([
            ...$data,
            'laboratory_id' => $laboratory->id,
            'created_by' => $request->user()->id,
        ]);
        ActivityLog::record($laboratory, 'created', $measurement, "Mesure « {$measurement->property} » saisie pour {$molecule->name}");

        return response()->json(['data' => ['id' => $measurement->id]], 201);
    }

    public function destroy(Laboratory $laboratory, Molecule $molecule, Measurement $measurement): JsonResponse
    {
        Gate::authorize('delete', $measurement);
        ActivityLog::record($laboratory, 'archived', $measurement, "Mesure « {$measurement->property} » archivée pour {$molecule->name}");
        $measurement->delete();

        return response()->json(null, 204);
    }
}
