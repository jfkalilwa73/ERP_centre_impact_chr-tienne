<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AffecterFamilleDisciple extends Model
{
    protected $table = 'affecter_famille_disciple';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = ['id_personne', 'id_famille_disciple', 'fonction', 'date_debut', 'date_fin', 'actif'];

    protected $casts = [
        'date_debut' => 'datetime',
        'date_fin' => 'datetime',
        'actif' => 'boolean',
    ];

    public function personne(): BelongsTo
    {
        return $this->belongsTo(Personne::class, 'id_personne');
    }

    public function familleDisciple(): BelongsTo
    {
        return $this->belongsTo(FamilleDisciple::class, 'id_famille_disciple', 'id_famille_disciple');
    }
}
