<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Molecule extends Model
{
    use SoftDeletes;

    public const DESCRIPTORS = [
        'molecular_formula', 'molecular_weight', 'exact_molecular_weight', 'logp', 'tpsa',
        'h_bond_donors', 'h_bond_acceptors', 'rotatable_bonds', 'heavy_atom_count',
        'ring_count', 'fraction_csp3',
    ];

    // Attributes are only assigned from validated input and science service responses, never from raw requests.
    protected $guarded = ['id', 'laboratory_id'];

    protected function casts(): array
    {
        return [
            'stereochemistry' => 'array',
            'warnings' => 'array',
            'conformer' => 'array',
            'molecular_weight' => 'float',
            'exact_molecular_weight' => 'float',
            'logp' => 'float',
            'tpsa' => 'float',
            'fraction_csp3' => 'float',
        ];
    }

    public static function structureHash(string $canonicalSmiles): string
    {
        return hash('sha256', $canonicalSmiles);
    }

    /** @return array<string, mixed> */
    public function descriptorValues(): array
    {
        return $this->only(self::DESCRIPTORS);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class);
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(MoleculeRevision::class);
    }

    public function measurements(): HasMany
    {
        return $this->hasMany(Measurement::class);
    }
}
