<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReunionFamilleDisciple extends Model
{
    protected $table = 'reunion_famille_disciple';

    protected $primaryKey = 'id_reunion';

    public $incrementing = false;

    protected $keyType = 'string';

    const CREATED_AT = 'date_creation';

    const UPDATED_AT = 'date_modification';

    protected $fillable = [
        'id_reunion', 'id_famille_disciple', 'titre', 'debut', 'fin',
        'lieu', 'statut', 'notes', 'cree_par', 'type_culte',
    ];

    protected $casts = [
        'debut' => 'datetime',
        'fin' => 'datetime',
        'statut' => 'string',
        'date_creation' => 'datetime',
        'date_modification' => 'datetime',
    ];

    public function familleDisciple(): BelongsTo
    {
        return $this->belongsTo(FamilleDisciple::class, 'id_famille_disciple');
    }

    public function presences(): HasMany
    {
        return $this->hasMany(PresenceFamilleDisciple::class, 'id_reunion');
    }

    public function taches(): HasMany
    {
        return $this->hasMany(TacheReunionFamilleDisciple::class, 'id_reunion')->orderBy('ordre');
    }

    public function rapports(): HasMany
    {
        return $this->hasMany(RapportFamilleDisciple::class, 'id_reunion')->orderByDesc('date_rapport');
    }

    public function creePar(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cree_par');
    }
}
