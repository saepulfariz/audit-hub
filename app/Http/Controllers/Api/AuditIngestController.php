<?php
// app/Http/Controllers/Api/AuditIngestController.php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\IngestAuditRequest;
use App\Jobs\DispatchAuditAlertJob;
use App\Models\AgentHost;
use App\Models\AuditProject;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class AuditIngestController extends Controller
{
    public function __invoke(IngestAuditRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        $run = DB::transaction(function () use ($data, $user) {
            $host = AgentHost::updateOrCreate(
                ['name' => $data['host']['name']],
                [
                    'user_id' => $user->id,
                    'os' => $data['host']['os'],
                    'last_seen_at' => now(),
                ]
            );

            $project = AuditProject::firstOrCreate(
                [
                    'agent_host_id' => $host->id,
                    'path' => $data['project']['path'],
                    'ecosystem' => $data['project']['ecosystem'],
                ],
                ['name' => $data['project']['name']]
            );

            $vulns = $data['vulnerabilities'] ?? [];

            $auditRun = $project->runs()->create([
                'status' => $data['status'],
                'exit_code' => $data['raw_exit_code'] ?? null,
                'findings_count' => count($vulns),
                'scanned_at' => $data['scanned_at'],
            ]);

            if (! empty($vulns)) {
                $rows = array_map(fn(array $v) => [
                    'audit_run_id' => $auditRun->id,
                    'package_name' => $v['package_name'],
                    'severity' => strtolower($v['severity'] ?? 'unknown'),
                    'advisory_id' => $v['advisory_id'] ?? null,
                    'cve' => $v['cve'] ?? null,
                    'title' => $v['title'] ?? null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ], $vulns);

                DB::table('audit_vulnerabilities')->insert($rows);
            }

            return $auditRun;
        });

        if ($run->status === 'vulnerable' && $run->findings_count > 0) {
            // DispatchAuditAlertJob::dispatch($run->id);
        }

        return response()->json([
            'ok' => true,
            'audit_run_id' => $run->id,
        ], 201);
    }
}
