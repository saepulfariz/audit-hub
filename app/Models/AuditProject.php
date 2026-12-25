<?php
// app/Models/AuditProject.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AuditProject extends Model
{
    protected $fillable = ['agent_host_id', 'name', 'path', 'ecosystem'];

    public function host(): BelongsTo
    {
        return $this->belongsTo(AgentHost::class, 'agent_host_id');
    }

    public function runs(): HasMany
    {
        return $this->hasMany(AuditRun::class);
    }
}
