<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PresenceFamilleDisciple extends Model
{
    protected $table = 'presence_famille_disciple';

    protected $primaryKey = 'id_presence';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $fillable = [
        'id_presence', 'id_famille_disciple', 'id_reunion', 'id_composition',
        'present', 'commentaire', 'enregistre_par',
        'statut', 'presence_dimanche_suivant',
    ];

    protected $casts = [
        'present' => 'boolean',
        'presence_dimanche_suivant' => 'boolean',
        'date_creation' => 'datetime',
    ];

    public function reunion(): BelongsTo
    {
        return $this->belongsTo(ReunionFamilleDisciple::class, 'id_reunion');
    }

    public function familleDisciple(): BelongsTo
    {
        return $this->belongsTo(FamilleDisciple::class, 'id_famille_disciple');
    }

    public function composition(): BelongsTo
    {
        return $this->belongsTo(CompositionFamilleDisciple::class, 'id_composition');
    }

    public function enregistrePar(): BelongsTo
    {
        return $this->belongsTo(User::class, 'enregistre_par');
    }
}
