import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Pagination } from '../Shared/Pagination';
import { History, Search, Loader2 } from 'lucide-react';

export const AuditLogsView: React.FC = () => {
  const { auditLogs, hasMoreAuditLogs, loadMoreAuditLogs } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loadingMore, setLoadingMore] = useState(false);

  const uniqueActions = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((l) => set.add(l.action));
    return Array.from(set).sort();
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (actionFilter !== 'All' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.performedBy.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, actionFilter, searchTerm]);

  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, page, pageSize]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      await loadMoreAuditLogs();
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <History className="w-5 h-5 text-[#641A16]" />
            <span>Immutable System Audit Logs</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Chronological history of employee edits, attendance & OT updates, approvals, and settings changes.
          </p>
        </div>

        <div className="text-xs font-mono text-zinc-600 bg-[#F3F3F3] px-3 py-2 rounded-lg border border-zinc-200 tabular-nums">
          Loaded: <strong className="text-[#292929]">{auditLogs.length}</strong> entries
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 flex flex-col sm:flex-row gap-3 items-center">
        <div className="flex-1 w-full relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder="Search audit logs by action, actor, or details..."
            className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-64 h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
        >
          <option value="All">All Actions</option>
          {uniqueActions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>

        {hasMoreAuditLogs && (
          <button
            type="button"
            disabled={loadingMore}
            onClick={handleLoadMore}
            className="h-10 px-4 bg-[#292929] hover:bg-zinc-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Load Older Logs</span>
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#F3F3F3] text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Performed By</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-zinc-500 text-sm">
                    No audit log entries match the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4 font-mono text-xs text-zinc-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs font-semibold text-[#641A16] whitespace-nowrap">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#292929] whitespace-nowrap">
                      {log.performedBy}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-700">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={filteredLogs.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
};
