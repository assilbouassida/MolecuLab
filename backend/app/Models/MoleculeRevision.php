<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MoleculeRevision extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['created_by', 'canonical_smiles', 'descriptors', 'rdkit_version'];

    protected function casts(): array
    {
        return ['descriptors' => 'array'];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
