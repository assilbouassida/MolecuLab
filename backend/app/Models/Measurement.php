<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** An experimentally measured value entered by a person. Kept apart from calculated descriptors. */
class Measurement extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'laboratory_id', 'created_by', 'property', 'value', 'unit', 'method', 'conditions', 'reference', 'measured_on',
    ];

    protected function casts(): array
    {
        return ['value' => 'float', 'measured_on' => 'date:Y-m-d'];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
