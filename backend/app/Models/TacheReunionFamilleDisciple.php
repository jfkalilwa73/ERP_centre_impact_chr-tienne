<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TacheReunionFamilleDisciple extends Model
{
    protected $table = 'tache_reunion_famille_disciple';

    protected $primaryKey = 'id_tache';

    public $incrementing = false;

    protected $keyType = 'string';

    const CREATED_AT = 'date_creation';

    const UPDATED_AT = 'date_modification';

    protected $fillable = [
        'id_tache', 'id_reunion', 'libelle', 'description', 'ordre',
        'terminee', 'terminee_par', 'terminee_le', 'cree_par',
    ];

    protected $casts = [
        'ordre' => 'integer',
        'terminee' => 'boolean',
        'terminee_le' => 'datetime',
        'date_creation' => 'datetime',
        'date_modification' => 'datetime',
    ];

    public function reunion(): BelongsTo
    {
        return $this->belongsTo(ReunionFamilleDisciple::class, 'id_reunion');
    }

    public function termineePar(): BelongsTo
    {
        return $this->belongsTo(User::class, 'terminee_par');
    }

    public function creePar(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cree_par');
    }
}
