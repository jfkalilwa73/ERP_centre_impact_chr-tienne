<?php

namespace App\Http\Requests\Pilotage;

use Illuminate\Foundation\Http\FormRequest;

class UpdateNotificationEtatRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'lus' => ['sometimes', 'array', 'max:2000'],
            'lus.*' => ['string', 'max:500'],
            'masques' => ['sometimes', 'array', 'max:2000'],
            'masques.*' => ['string', 'max:500'],
        ];
    }
}
