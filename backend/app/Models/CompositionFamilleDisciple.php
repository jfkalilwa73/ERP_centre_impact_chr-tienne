<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CompositionFamilleDisciple extends Model
{
    protected $table = 'composition_famille_disciple';

    protected $primaryKey = 'id_composition';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $fillable = [
        'id_composition', 'id_famille_disciple', 'id_membre', 'id_personne',
        'departement_origine_id', 'date_debut', 'date_fin', 'actif',
        'nouveau_venu', 'commentaire_integration', 'suivi_familial_termini',
    ];

    protected $casts = [
        'date_debut' => 'datetime',
        'date_fin' => 'datetime',
        'actif' => 'boolean',
        'nouveau_venu' => 'boolean',
        'suivi_familial_termini' => 'boolean',
    ];

    public function familleDisciple(): BelongsTo
    {
        return $this->belongsTo(FamilleDisciple::class, 'id_famille_disciple');
    }

    public function membre(): BelongsTo
    {
        return $this->belongsTo(Membre::class, 'id_membre');
    }

    public function personne(): BelongsTo
    {
        return $this->belongsTo(Personne::class, 'id_personne');
    }

    public function departementOrigine(): BelongsTo
    {
        return $this->belongsTo(Departement::class, 'departement_origine_id');
    }

    public function presences(): HasMany
    {
        return $this->hasMany(PresenceFamilleDisciple::class, 'id_composition');
    }
}
