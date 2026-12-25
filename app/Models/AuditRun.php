<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AuditRun extends Model
{
    protected $fillable = ['audit_project_id', 'status', 'exit_code', 'findings_count', 'scanned_at'];

    protected $casts = ['scanned_at' => 'datetime'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(AuditProject::class, 'audit_project_id');
    }
}
