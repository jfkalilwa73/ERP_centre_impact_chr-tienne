<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationEtat extends Model
{
    protected $table = 'notification_etat';

    protected $fillable = ['user_id', 'etat'];

    protected $casts = [
        'etat' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
