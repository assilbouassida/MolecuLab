<?php

namespace App\Http\Resources;

use App\Models\Molecule;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Molecule */
class MoleculeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'notes' => $this->notes,
            'canonical_smiles' => $this->canonical_smiles,
            'inchi' => $this->inchi,
            'inchikey' => $this->inchikey,
            'svg' => $this->svg,
            'molblock_2d' => $this->molblock_2d,
            'formal_charge' => $this->formal_charge,
            'aromatic_atom_count' => $this->aromatic_atom_count,
            'stereochemistry' => $this->stereochemistry,
            'warnings' => $this->warnings,
            'descriptors' => $this->descriptorValues(),
            'descriptor_source' => ['type' => 'calculated', 'software' => "RDKit {$this->rdkit_version}"],
            'conformer' => $this->whenHas('conformer'),
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator?->only(['id', 'name'])),
            'projects' => $this->whenLoaded('projects', fn () => $this->projects->map->only(['id', 'name'])),
            'measurements' => $this->whenLoaded('measurements', fn () => $this->measurements->map(fn ($m) => [
                ...$m->only(['id', 'property', 'value', 'unit', 'method', 'conditions', 'reference']),
                'measured_on' => $m->measured_on->format('Y-m-d'),
                'recorded_by' => $m->creator?->name,
                'can_delete' => $request->user()->can('delete', $m),
            ])),
            'revisions' => $this->whenLoaded('revisions', fn () => $this->revisions->map(fn ($r) => [
                ...$r->only(['id', 'canonical_smiles', 'descriptors', 'rdkit_version', 'created_at']),
                'created_by' => $r->creator?->name,
            ])),
            'permissions' => $this->when($this->relationLoaded('measurements'), fn () => [
                'update' => $request->user()->can('update', $this->resource),
                'delete' => $request->user()->can('delete', $this->resource),
            ]),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
