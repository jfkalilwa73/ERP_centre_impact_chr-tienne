<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotePastorale extends Model
{
    protected $table = 'note_pastorale';

    protected $primaryKey = 'id_note';

    public $incrementing = false;

    protected $keyType = 'string';

    const CREATED_AT = 'date_creation';

    const UPDATED_AT = 'date_modification';

    protected $fillable = [
        'id_note', 'id_personne', 'contenu', 'auteur_id',
    ];

    protected $casts = [
        'contenu' => 'encrypted',
    ];

    public function personne(): BelongsTo
    {
        return $this->belongsTo(Personne::class, 'id_personne', 'id_personne');
    }

    public function auteur(): BelongsTo
    {
        return $this->belongsTo(User::class, 'auteur_id');
    }
}
