<?php

namespace App\Http\Requests\Identite;

use Illuminate\Foundation\Http\FormRequest;

class StoreNotePastoraleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'contenu' => ['required', 'string', 'min:1', 'max:5000'],
        ];
    }
}
