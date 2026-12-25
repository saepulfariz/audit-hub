<?php
// app/Models/AgentHost.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AgentHost extends Model
{
    protected $fillable = ['user_id', 'name', 'os', 'last_seen_at'];

    protected $casts = ['last_seen_at' => 'datetime'];

    public function projects(): HasMany
    {
        return $this->hasMany(AuditProject::class);
    }
}
