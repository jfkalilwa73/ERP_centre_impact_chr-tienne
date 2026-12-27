<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProgrammationFamilleDisciple extends Model
{
    protected $table = 'programmation_famille_disciple';
    protected $primaryKey = 'semaine_debut';
    public $incrementing = false;
    protected $keyType = 'string';

    const CREATED_AT = 'date_creation';
    const UPDATED_AT = 'date_modification';

    protected $fillable = ['semaine_debut', 'id_famille_disciple', 'user_id'];

    protected $casts = ['semaine_debut' => 'date'];

    public function familleDisciple(): BelongsTo
    {
        return $this->belongsTo(FamilleDisciple::class, 'id_famille_disciple');
    }
}
