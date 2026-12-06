<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ActivityLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'action', 'subject_type', 'subject_id', 'description'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function record(Laboratory $laboratory, string $action, Model $subject, string $description): void
    {
        $laboratory->activityLogs()->create([
            'user_id' => auth()->id(),
            'action' => $action,
            'subject_type' => strtolower(class_basename($subject)),
            'subject_id' => $subject->getKey(),
            'description' => mb_strimwidth($description, 0, 250, '...'),
        ]);
    }
}
