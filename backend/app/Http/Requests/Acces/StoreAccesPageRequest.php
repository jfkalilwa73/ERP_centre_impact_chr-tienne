<?php

namespace App\Http\Requests\Acces;

use App\Services\Acces\AccesPageService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAccesPageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'pages_application_configurees' => $this->input(
                'pagesApplicationConfigurees',
                $this->input('pages_application_configurees', false),
            ),
        ]);
    }

    public function rules(): array
    {
        return [
            'pages' => ['required', 'array'],
            'pages.*' => ['string', Rule::in(AccesPageService::PAGES)],
            'pages_application_configurees' => ['required', 'boolean'],
        ];
    }
}
