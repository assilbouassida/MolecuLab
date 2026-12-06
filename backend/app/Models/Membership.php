<?php

namespace App\Models;

use App\Enums\LabRole;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Membership extends Model
{
    protected $table = 'laboratory_user';

    protected $fillable = ['laboratory_id', 'user_id', 'role'];

    protected function casts(): array
    {
        return ['role' => LabRole::class];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function laboratory(): BelongsTo
    {
        return $this->belongsTo(Laboratory::class);
    }
}
