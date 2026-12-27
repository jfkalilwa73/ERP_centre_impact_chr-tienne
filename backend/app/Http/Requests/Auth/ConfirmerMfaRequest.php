<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class ConfirmerMfaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'codeTotp' => ['required', 'string', 'size:6'],
        ];
    }

    public function messages(): array
    {
        return [
            'codeTotp.required' => 'Le code de vérification est obligatoire.',
            'codeTotp.size' => 'Le code de vérification doit contenir 6 chiffres.',
        ];
    }
}
