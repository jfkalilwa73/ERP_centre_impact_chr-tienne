<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccesPageUnite extends Model
{
    protected $table = 'acces_page_unite';

    protected $primaryKey = 'id_regle';

    public $incrementing = false;

    protected $keyType = 'string';

    const CREATED_AT = 'date_creation';

    const UPDATED_AT = 'date_modification';

    protected $fillable = [
        'id_regle',
        'type_unite',
        'id_unite',
        'id_personne',
        'pages',
        'pages_application_configurees',
    ];

    protected $casts = [
        'pages' => 'array',
        'pages_application_configurees' => 'boolean',
    ];

    public function personne(): BelongsTo
    {
        return $this->belongsTo(Personne::class, 'id_personne');
    }
}
