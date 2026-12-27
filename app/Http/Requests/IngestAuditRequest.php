<?php
// app/Http/Requests/IngestAuditRequest.php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IngestAuditRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->tokenCan('audit:ingest') ?? false;
    }

    public function rules(): array
    {
        return [
            'host.name' => ['required', 'string', 'max:120'],
            'host.os' => ['required', 'in:windows,linux'],
            'project.name' => ['required', 'string', 'max:150'],
            'project.path' => ['required', 'string', 'max:500'],
            'project.ecosystem' => ['required', 'in:composer,npm,pip'],
            'status' => ['required', 'in:clean,vulnerable,failed'],
            'scanned_at' => ['required', 'date'],
            'raw_exit_code' => ['nullable', 'integer'],
            'vulnerabilities' => ['array'],
            'vulnerabilities.*.package_name' => ['required_with:vulnerabilities', 'string', 'max:200'],
            'vulnerabilities.*.severity' => ['nullable', 'string', 'max:20'],
            'vulnerabilities.*.advisory_id' => ['nullable', 'string', 'max:100'],
            'vulnerabilities.*.cve' => ['nullable', 'string', 'max:100'],
            'vulnerabilities.*.title' => ['nullable', 'string', 'max:500'],
        ];
    }
}
