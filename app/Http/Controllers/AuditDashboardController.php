<?php

namespace App\Http\Controllers;

use App\Models\AgentHost;
use App\Models\AuditRun;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AuditDashboardController extends Controller
{
    public function index(Request $request): Response
    {
        $filters = [
            'search' => trim((string) $request->string('search')),
            'status' => (string) $request->string('status'),
            'ecosystem' => (string) $request->string('ecosystem'),
            'host_id' => (string) $request->string('host_id'),
        ];

        $runsQuery = AuditRun::query()
            ->with([
                'project:id,agent_host_id,name,path,ecosystem',
                'project.host:id,user_id,name,os,last_seen_at',
                'vulnerabilities:id,audit_run_id,package_name,severity,advisory_id,cve,title',
            ])
            ->when($filters['status'] !== '', fn($q) => $q->where('status', $filters['status']))
            ->when($filters['ecosystem'] !== '', function ($q) use ($filters) {
                $q->whereHas('project', fn($pq) => $pq->where('ecosystem', $filters['ecosystem']));
            })
            ->when($filters['host_id'] !== '', function ($q) use ($filters) {
                $q->whereHas('project', fn($pq) => $pq->where('agent_host_id', $filters['host_id']));
            })
            ->when($filters['search'] !== '', function ($q) use ($filters) {
                $term = '%' . $filters['search'] . '%';
                $q->where(function ($sub) use ($term) {
                    $sub->whereHas('project', function ($pq) use ($term) {
                        $pq->where('name', 'like', $term)
                            ->orWhere('path', 'like', $term)
                            ->orWhereHas('host', fn($hq) => $hq->where('name', 'like', $term));
                    })->orWhereHas('vulnerabilities', function ($vq) use ($term) {
                        $vq->where('package_name', 'like', $term)
                            ->orWhere('cve', 'like', $term)
                            ->orWhere('advisory_id', 'like', $term);
                    });
                });
            })
            ->latest('scanned_at')
            ->latest('id');

        $runs = $runsQuery->paginate(15)->withQueryString();

        $hosts = AgentHost::query()
            ->withCount('projects')
            ->orderBy('name')
            ->get(['id', 'name', 'os', 'last_seen_at']);

        $tokens = $request->user()
            ->tokens()
            ->latest('id')
            ->get(['id', 'name', 'abilities', 'last_used_at', 'created_at']);

        $summary = [
            'hosts_count' => $hosts->count(),
            'vulnerable_runs' => AuditRun::where('status', 'vulnerable')->count(),
            'clean_runs' => AuditRun::where('status', 'clean')->count(),
            'failed_runs' => AuditRun::where('status', 'failed')->count(),
        ];

        return Inertia::render('auditsa/index', [
            'filters' => $filters,
            'summary' => $summary,
            'hosts' => $hosts,
            'runs' => $runs,
            'tokens' => $tokens,
            'flash' => [
                'new_agent_token' => $request->session()->get('new_agent_token'),
            ],
        ]);
    }
}
