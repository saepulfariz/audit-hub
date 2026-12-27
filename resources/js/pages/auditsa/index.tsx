import { useState } from "react";
import { Head, Link, router, useForm } from "@inertiajs/react";
import type { BreadcrumbItem } from "@/types";

type Vulnerability = {
    id: number;
    package_name: string;
    severity: string;
    advisory_id: string | null;
    cve: string | null;
    title: string | null;
};

type HostItem = {
    id: number;
    name: string;
    os: string;
    last_seen_at: string | null;
    projects_count?: number;
};

type RunItem = {
    id: number;
    status: "clean" | "vulnerable" | "failed" | string;
    exit_code: number | null;
    findings_count: number;
    scanned_at: string;
    project: {
        id: number;
        name: string;
        path: string;
        ecosystem: string;
        host: HostItem;
    };
    vulnerabilities: Vulnerability[];
};

type TokenItem = {
    id: number;
    name: string;
    abilities: string[] | null;
    last_used_at: string | null;
    created_at: string | null;
};

type PaginationLink = {
    url: string | null;
    label: string;
    active: boolean;
};

type Props = {
    filters: {
        search: string;
        status: string;
        ecosystem: string;
        host_id: string;
    };
    summary: {
        hosts_count: number;
        vulnerable_runs: number;
        clean_runs: number;
        failed_runs: number;
    };
    hosts: HostItem[];
    runs: {
        data: RunItem[];
        links: PaginationLink[];
    };
    tokens: TokenItem[];
    flash?: {
        new_agent_token?: string | null;
    };
};

const cardClass =
    "rounded-xl border border-sidebar-border/70 bg-card text-card-foreground dark:border-sidebar-border";

const inputClass =
    "h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function statusBadgeClass(status: string): string {
    switch (status) {
        case "vulnerable":
            return "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400";
        case "clean":
            return "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
        default:
            return "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400";
    }
}

function severityBadgeClass(severity: string): string {
    switch (severity.toLowerCase()) {
        case "critical":
            return "bg-rose-600 text-white";
        case "high":
            return "bg-orange-500 text-white";
        case "medium":
            return "border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300";
        case "low":
            return "border border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300";
        default:
            return "border border-border bg-muted text-muted-foreground";
    }
}

export default function AuditsIndex({
    filters,
    summary,
    hosts,
    runs,
    tokens,
    flash,
}: Props) {
    const [selectedRun, setSelectedRun] = useState<RunItem | null>(null);
    const [copied, setCopied] = useState(false);

    const filterForm = useForm({
        search: filters.search ?? "",
        status: filters.status ?? "",
        ecosystem: filters.ecosystem ?? "",
        host_id: filters.host_id ?? "",
    });

    const tokenForm = useForm({
        name: "",
    });

    const applyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        router.get("/audits", filterForm.data, {
            preserveState: true,
            replace: true,
        });
    };

    const resetFilters = () => {
        filterForm.setData({
            search: "",
            status: "",
            ecosystem: "",
            host_id: "",
        });
        router.get("/audits", {}, { preserveState: true, replace: true });
    };

    const createToken = (e: React.FormEvent) => {
        e.preventDefault();
        tokenForm.post("/settings/agent-tokens", {
            preserveScroll: true,
            onSuccess: () => tokenForm.reset(),
        });
    };

    const revokeToken = (tokenId: number) => {
        router.delete(`/settings/agent-tokens/${tokenId}`, {
            preserveScroll: true,
        });
    };

    const copyToken = async (value: string) => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <>
            <Head title="AuditPulse" />

            <div className="flex h-full flex-1 flex-col gap-4 overflow-x-auto rounded-xl p-4">
                {/* Baris 1: 4 Kartu Metrik */}
                <div className="grid auto-rows-min gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className={`${cardClass} p-4`}>
                        <div className="text-xs font-medium text-muted-foreground">
                            Agent Hosts
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tabular-nums">
                            {summary.hosts_count}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                            Windows & Linux terdaftar
                        </div>
                    </div>

                    <div className={`${cardClass} p-4`}>
                        <div className="text-xs font-medium text-muted-foreground">
                            Vulnerable Runs
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tabular-nums text-red-600 dark:text-red-400">
                            {summary.vulnerable_runs}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                            Perlu pengecekan CVE
                        </div>
                    </div>

                    <div className={`${cardClass} p-4`}>
                        <div className="text-xs font-medium text-muted-foreground">
                            Clean Runs
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {summary.clean_runs}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                            Tidak ada advisory aktif
                        </div>
                    </div>

                    <div className={`${cardClass} p-4`}>
                        <div className="text-xs font-medium text-muted-foreground">
                            Failed Runs
                        </div>
                        <div className="mt-1.5 text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                            {summary.failed_runs}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                            Error CLI / ingest
                        </div>
                    </div>
                </div>

                {/* Baris 2: Panel Utama (Riwayat Audit) + Panel Samping (Token Agent) */}
                <div className="grid flex-1 gap-4 xl:grid-cols-12">
                    {/* Kolom Utama: Filter + Tabel Riwayat */}
                    <div className="flex flex-col gap-4 xl:col-span-8">
                        <form
                            onSubmit={applyFilters}
                            className={`${cardClass} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12`}
                        >
                            <input
                                type="text"
                                value={filterForm.data.search}
                                onChange={(e) =>
                                    filterForm.setData("search", e.target.value)
                                }
                                placeholder="Cari host, project, CVE, package..."
                                className={`${inputClass} lg:col-span-4`}
                            />

                            <select
                                value={filterForm.data.host_id}
                                onChange={(e) =>
                                    filterForm.setData(
                                        "host_id",
                                        e.target.value,
                                    )
                                }
                                className={`${inputClass} lg:col-span-3`}
                            >
                                <option value="">Semua Host</option>
                                {hosts.map((h) => (
                                    <option key={h.id} value={String(h.id)}>
                                        {h.name} ({h.os})
                                    </option>
                                ))}
                            </select>

                            <select
                                value={filterForm.data.ecosystem}
                                onChange={(e) =>
                                    filterForm.setData(
                                        "ecosystem",
                                        e.target.value,
                                    )
                                }
                                className={`${inputClass} lg:col-span-2`}
                            >
                                <option value="">Ecosystem</option>
                                <option value="composer">composer</option>
                                <option value="npm">npm</option>
                                <option value="pip">pip</option>
                            </select>

                            <select
                                value={filterForm.data.status}
                                onChange={(e) =>
                                    filterForm.setData("status", e.target.value)
                                }
                                className={`${inputClass} lg:col-span-3`}
                            >
                                <option value="">Semua Status</option>
                                <option value="vulnerable">vulnerable</option>
                                <option value="clean">clean</option>
                                <option value="failed">failed</option>
                            </select>

                            <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-12">
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium hover:bg-accent"
                                >
                                    Reset
                                </button>
                                <button
                                    type="submit"
                                    className="h-9 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90"
                                >
                                    Terapkan Filter
                                </button>
                            </div>
                        </form>

                        <div
                            className={`${cardClass} flex flex-1 flex-col overflow-hidden`}
                        >
                            <div className="flex items-center justify-between border-b border-sidebar-border/70 px-4 py-3 dark:border-sidebar-border">
                                <div>
                                    <h2 className="text-sm font-semibold">
                                        Riwayat Audit Runs
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Laporan push terbaru dari agent Windows
                                        & Linux
                                    </p>
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-sm">
                                    <thead>
                                        <tr className="border-b border-sidebar-border/70 bg-muted/40 text-left text-xs text-muted-foreground dark:border-sidebar-border">
                                            <th className="px-4 py-2.5 font-medium">
                                                Host
                                            </th>
                                            <th className="px-4 py-2.5 font-medium">
                                                Project
                                            </th>
                                            <th className="px-4 py-2.5 font-medium">
                                                Eco
                                            </th>
                                            <th className="px-4 py-2.5 font-medium">
                                                Status
                                            </th>
                                            <th className="px-4 py-2.5 font-medium">
                                                Temuan
                                            </th>
                                            <th className="px-4 py-2.5 font-medium">
                                                Scanned
                                            </th>
                                            <th className="px-4 py-2.5 text-right font-medium">
                                                Detail
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {runs.data.map((run) => (
                                            <tr
                                                key={run.id}
                                                className="border-b border-sidebar-border/50 last:border-b-0 hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium">
                                                        {run.project.host.name}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {run.project.host.os}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium">
                                                        {run.project.name}
                                                    </div>
                                                    <div className="max-w-[220px] truncate text-xs text-muted-foreground">
                                                        {run.project.path}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-xs uppercase text-muted-foreground">
                                                    {run.project.ecosystem}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <span
                                                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(
                                                            run.status,
                                                        )}`}
                                                    >
                                                        {run.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 font-medium tabular-nums">
                                                    {run.findings_count}
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-muted-foreground">
                                                    {new Date(
                                                        run.scanned_at,
                                                    ).toLocaleString()}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedRun(run)
                                                        }
                                                        className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent"
                                                    >
                                                        Lihat (
                                                        {
                                                            run.vulnerabilities
                                                                .length
                                                        }
                                                        )
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}

                                        {runs.data.length === 0 && (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                                                >
                                                    Belum ada data hasil audit.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {runs.links.length > 3 && (
                                <div className="mt-auto flex flex-wrap gap-1 border-t border-sidebar-border/70 px-4 py-3 dark:border-sidebar-border">
                                    {runs.links.map((link, idx) =>
                                        link.url ? (
                                            <Link
                                                key={idx}
                                                href={link.url}
                                                preserveScroll
                                                className={`rounded-md border px-2.5 py-1 text-xs ${
                                                    link.active
                                                        ? "border-primary bg-primary text-primary-foreground"
                                                        : "border-input bg-background hover:bg-accent"
                                                }`}
                                                dangerouslySetInnerHTML={{
                                                    __html: link.label,
                                                }}
                                            />
                                        ) : (
                                            <span
                                                key={idx}
                                                className="rounded-md border border-input/60 px-2.5 py-1 text-xs text-muted-foreground"
                                                dangerouslySetInnerHTML={{
                                                    __html: link.label,
                                                }}
                                            />
                                        ),
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Kolom Samping: Sanctum Tokens */}
                    <div className="flex flex-col gap-4 xl:col-span-4">
                        <div className={`${cardClass} space-y-4 p-4`}>
                            <div>
                                <h2 className="text-sm font-semibold">
                                    Agent Sanctum Tokens
                                </h2>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    Scope <code>audit:ingest</code> untuk push
                                    laporan dari agent.
                                </p>
                            </div>

                            <form
                                onSubmit={createToken}
                                className="flex flex-col gap-2 sm:flex-row xl:flex-col"
                            >
                                <input
                                    type="text"
                                    value={tokenForm.data.name}
                                    onChange={(e) =>
                                        tokenForm.setData(
                                            "name",
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Nama token (mis. win-srv-01)"
                                    className={`${inputClass} flex-1`}
                                    required
                                />
                                <button
                                    type="submit"
                                    disabled={tokenForm.processing}
                                    className="h-9 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                                >
                                    Buat Token
                                </button>
                            </form>

                            {flash?.new_agent_token && (
                                <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                                    <div className="font-medium text-amber-700 dark:text-amber-300">
                                        Token baru (tampil sekali):
                                    </div>
                                    <code className="block break-all rounded border border-border bg-background p-2">
                                        {flash.new_agent_token}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            copyToken(flash.new_agent_token!)
                                        }
                                        className="rounded-md border border-input bg-background px-2.5 py-1 font-medium hover:bg-accent"
                                    >
                                        {copied ? "Tersalin" : "Salin Token"}
                                    </button>
                                </div>
                            )}

                            <div className="divide-y divide-sidebar-border/60 border-t border-sidebar-border/70 dark:border-sidebar-border">
                                {tokens.map((t) => (
                                    <div
                                        key={t.id}
                                        className="flex items-center justify-between gap-2 py-2.5 text-xs"
                                    >
                                        <div className="min-w-0">
                                            <div className="truncate font-medium">
                                                {t.name}
                                            </div>
                                            <div className="text-muted-foreground">
                                                {t.last_used_at
                                                    ? `Used ${new Date(
                                                          t.last_used_at,
                                                      ).toLocaleDateString()}`
                                                    : "Belum dipakai"}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => revokeToken(t.id)}
                                            className="shrink-0 rounded-md border border-red-500/30 px-2 py-1 text-red-600 hover:bg-red-500/10 dark:text-red-400"
                                        >
                                            Cabut
                                        </button>
                                    </div>
                                ))}

                                {tokens.length === 0 && (
                                    <div className="py-6 text-center text-xs text-muted-foreground">
                                        Belum ada token agent.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modal Detail Vulnerabilities */}
            {selectedRun && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    onClick={() => setSelectedRun(null)}
                >
                    <div
                        className={`${cardClass} max-h-[80vh] w-full max-w-2xl space-y-4 overflow-y-auto p-5`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-sidebar-border/70 pb-3 dark:border-sidebar-border">
                            <div>
                                <h3 className="text-sm font-semibold">
                                    {selectedRun.project.host.name} /{" "}
                                    {selectedRun.project.name}
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    {selectedRun.project.ecosystem} •{" "}
                                    {selectedRun.project.path}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRun(null)}
                                className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent"
                            >
                                Tutup
                            </button>
                        </div>

                        {selectedRun.vulnerabilities.length === 0 ? (
                            <p className="py-4 text-center text-sm text-muted-foreground">
                                Tidak ada detail vulnerability pada run ini.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {selectedRun.vulnerabilities.map((v) => (
                                    <div
                                        key={v.id}
                                        className="space-y-1 rounded-lg border border-sidebar-border/70 bg-muted/20 p-3 text-sm dark:border-sidebar-border"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-medium">
                                                {v.package_name}
                                            </span>
                                            <span
                                                className={`rounded-md px-2 py-0.5 text-xs font-medium ${severityBadgeClass(
                                                    v.severity,
                                                )}`}
                                            >
                                                {v.severity}
                                            </span>
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {v.cve ||
                                                v.advisory_id ||
                                                "No CVE/Advisory ID"}
                                        </div>
                                        {v.title && (
                                            <div className="text-xs">
                                                {v.title}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}

AuditsIndex.layout = {
    breadcrumbs: [
        {
            title: "AuditPulse",
            href: "/audits",
        },
    ] satisfies BreadcrumbItem[],
};
