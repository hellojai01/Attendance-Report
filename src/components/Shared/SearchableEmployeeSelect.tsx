import React, { useState, useRef, useEffect } from 'react';
import { Employee } from '../../types';
import { Search, ChevronDown, X } from 'lucide-react';

interface SearchableEmployeeSelectProps {
  employees: Employee[];
  value: string;
  onChange: (empId: string) => void;
  disabled?: boolean;
  includeAllOption?: boolean;
  allLabel?: string;
  placeholder?: string;
}

export const SearchableEmployeeSelect: React.FC<SearchableEmployeeSelectProps> = ({
  employees,
  value,
  onChange,
  disabled = false,
  includeAllOption = false,
  allLabel = 'All Employees',
  placeholder = 'Select employee...',
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selected = employees.find((e) => e.id === value);
  const filtered = employees
    .filter((e) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        e.id.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q)
      );
    })
    .slice(0, 80);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="w-full h-10 px-3 bg-white border border-zinc-300 rounded-lg text-sm text-[#292929] flex items-center justify-between gap-2 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#641A16]"
      >
        <span className="truncate text-left">
          {value === 'All' && includeAllOption
            ? allLabel
            : selected
            ? `${selected.id} · ${selected.name} (${selected.department})`
            : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-zinc-200 rounded-lg shadow-lg z-50 overflow-hidden">
          <div className="p-2 border-b border-zinc-100 flex items-center gap-2 bg-[#F3F3F3]">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, name, dept..."
              className="w-full bg-transparent text-xs text-[#292929] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-zinc-100">
            {includeAllOption && (
              <button
                type="button"
                onClick={() => {
                  onChange('All');
                  setOpen(false);
                  setSearch('');
                }}
                className={`w-full px-3 py-2 text-left text-xs hover:bg-[#F3F3F3] ${
                  value === 'All' ? 'bg-[#641A16]/10 font-semibold text-[#641A16]' : 'text-[#292929]'
                }`}
              >
                {allLabel}
              </button>
            )}
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-xs text-zinc-500 text-center">
                No matching employees
              </div>
            ) : (
              filtered.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => {
                    onChange(emp.id);
                    setOpen(false);
                    setSearch('');
                  }}
                  className={`w-full px-3 py-2 text-left text-xs hover:bg-[#F3F3F3] flex items-center justify-between gap-2 ${
                    emp.id === value
                      ? 'bg-[#641A16]/10 font-semibold text-[#641A16]'
                      : 'text-[#292929]'
                  }`}
                >
                  <span className="truncate">
                    <span className="font-mono font-semibold">{emp.id}</span> · {emp.name}
                  </span>
                  <span className="text-[11px] text-zinc-500 shrink-0">{emp.department}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
