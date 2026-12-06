<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Molecule;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Writes structures to the library. All chemistry comes from the science service. */
class MoleculeRegistry
{
    public function __construct(private readonly ScienceClient $science) {}

    public function register(Laboratory $laboratory, int $userId, array $data): Molecule
    {
        $attributes = $this->structureAttributes($data['structure'], $data['format']);
        $this->assertUnique($laboratory->id, $attributes['structure_hash']);

        return $this->guardDuplicate(fn () => DB::transaction(function () use ($laboratory, $userId, $data, $attributes) {
            $molecule = $laboratory->molecules()->create([
                'name' => $data['name'],
                'notes' => $data['notes'] ?? null,
                'created_by' => $userId,
                ...$attributes,
            ]);
            $this->snapshot($molecule, $userId);
            ActivityLog::record($laboratory, 'created', $molecule, "Molécule {$molecule->name} enregistrée");

            return $molecule;
        }));
    }

    public function update(Laboratory $laboratory, Molecule $molecule, int $userId, array $data): Molecule
    {
        $changes = array_intersect_key($data, array_flip(['name', 'notes']));
        $structureChanged = false;

        if (isset($data['structure'])) {
            $attributes = $this->structureAttributes($data['structure'], $data['format']);
            if ($attributes['structure_hash'] !== $molecule->structure_hash) {
                // Measured values belong to the substance that was measured.
                if ($molecule->measurements()->exists()) {
                    throw ValidationException::withMessages([
                        'structure' => 'Cette molécule possède des mesures expérimentales : sa structure est verrouillée. Enregistrez la nouvelle structure comme une autre molécule.',
                    ]);
                }
                $this->assertUnique($laboratory->id, $attributes['structure_hash']);
                $changes = [...$changes, ...$attributes, 'conformer' => null];
                $structureChanged = true;
            }
        }

        return $this->guardDuplicate(fn () => DB::transaction(function () use ($laboratory, $molecule, $userId, $changes, $structureChanged) {
            $molecule->update($changes);
            if ($structureChanged) {
                $this->snapshot($molecule, $userId);
            }
            ActivityLog::record(
                $laboratory,
                'updated',
                $molecule,
                $molecule->name.($structureChanged ? ' : structure modifiée' : ' : informations mises à jour'),
            );

            return $molecule;
        }));
    }

    private function structureAttributes(string $structure, string $format): array
    {
        $result = $this->science->analyze($structure, $format);

        return [
            'input_format' => $format,
            'input_structure' => $structure,
            'canonical_smiles' => $result['canonical_smiles'],
            'structure_hash' => Molecule::structureHash($result['canonical_smiles']),
            'inchi' => $result['inchi'],
            'inchikey' => $result['inchikey'],
            'molblock_2d' => $result['molblock_2d'],
            'svg' => $result['svg'],
            'formal_charge' => $result['formal_charge'],
            'aromatic_atom_count' => $result['aromatic_atom_count'],
            'stereochemistry' => $result['stereochemistry'],
            'warnings' => $result['warnings'],
            'rdkit_version' => $result['rdkit_version'],
            ...array_intersect_key($result['descriptors'], array_flip(Molecule::DESCRIPTORS)),
        ];
    }

    private function snapshot(Molecule $molecule, int $userId): void
    {
        $molecule->revisions()->create([
            'created_by' => $userId,
            'canonical_smiles' => $molecule->canonical_smiles,
            'descriptors' => $molecule->descriptorValues(),
            'rdkit_version' => $molecule->rdkit_version,
        ]);
    }

    private function assertUnique(int $laboratoryId, string $hash): void
    {
        $existing = Molecule::withTrashed()->where('laboratory_id', $laboratoryId)->where('structure_hash', $hash)->first();
        if ($existing?->trashed()) {
            throw $this->duplicate("Cette structure est archivée sous le nom « {$existing->name} » : restaurez-la depuis les Archives plutôt que de la recréer.");
        }
        if ($existing) {
            throw $this->duplicate("Cette structure est déjà enregistrée sous le nom « {$existing->name} ».");
        }
    }

    /** Covers two people registering the same structure at the same moment. */
    private function guardDuplicate(callable $write): Molecule
    {
        try {
            return $write();
        } catch (UniqueConstraintViolationException) {
            throw $this->duplicate('Cette structure est déjà enregistrée.');
        }
    }

    private function duplicate(string $message): ValidationException
    {
        return ValidationException::withMessages(['structure' => $message]);
    }
}
