<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RapportFamilleDisciple extends Model
{
    protected $table = 'rapport_famille_disciple';

    protected $primaryKey = 'id_rapport';

    public $incrementing = false;

    protected $keyType = 'string';

    const CREATED_AT = 'date_creation';

    const UPDATED_AT = 'date_modification';

    protected $fillable = [
        'id_rapport', 'id_reunion', 'type_rapport', 'titre', 'contenu',
        'auteur_id', 'date_rapport',
    ];

    protected $casts = [
        'contenu' => 'array',
        'date_rapport' => 'datetime',
        'date_creation' => 'datetime',
        'date_modification' => 'datetime',
    ];

    public function reunion(): BelongsTo
    {
        return $this->belongsTo(ReunionFamilleDisciple::class, 'id_reunion');
    }

    public function auteur(): BelongsTo
    {
        return $this->belongsTo(User::class, 'auteur_id');
    }
}
