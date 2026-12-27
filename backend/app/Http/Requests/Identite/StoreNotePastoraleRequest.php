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

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'contenu.required' => 'Le contenu de la note est obligatoire.',
            'contenu.min' => 'Le contenu de la note est obligatoire.',
            'contenu.max' => 'Le contenu de la note ne peut pas dépasser 5000 caractères.',
        ];
    }
}
