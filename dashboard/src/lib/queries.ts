import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { DashboardSummary, Employee, EntryStatus, Page, Period, Report, SavedExport, Shift, TimeEntry } from '../types';
import { api, query } from './api';

export interface EntryFilter {
  employeeId?: string;
  from?: string;
  to?: string;
  status?: EntryStatus;
  page?: number;
  pageSize?: number;
}

export interface ReportFilter {
  from: string;
  to: string;
  period: Period;
  employeeId?: string;
}

export const useDashboard = () =>
  useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardSummary>('/dashboard/summary'),
    refetchInterval: 60_000,
  });

export const useEmployees = () =>
  useQuery({ queryKey: ['employees'], queryFn: () => api.get<Employee[]>('/employees'), staleTime: 300_000 });

export const useEntries = (filter: EntryFilter) =>
  useQuery({
    queryKey: ['entries', filter],
    queryFn: () => api.get<Page<TimeEntry>>(`/time-entries${query({ ...filter })}`),
    placeholderData: keepPreviousData,
  });

export const useShifts = (week: string) =>
  useQuery({
    queryKey: ['shifts', week],
    queryFn: () => api.get<Shift[]>(`/shifts${query({ week })}`),
    placeholderData: keepPreviousData,
  });

export const useReport = (filter: ReportFilter) =>
  useQuery({
    queryKey: ['report', filter],
    queryFn: () => api.get<Report>(`/reports/summary${query({ ...filter })}`),
    enabled: Boolean(filter.from && filter.to && filter.from <= filter.to),
    placeholderData: keepPreviousData,
  });

export const useSavedExports = () =>
  useQuery({ queryKey: ['exports'], queryFn: () => api.get<SavedExport[]>('/reports/exports') });

/** Every change ends in a toast, and everything that shows time or shifts reloads. */
function useAction<Input, Output>(action: (input: Input) => Promise<Output>, done: (output: Output, input: Input) => string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (output, input) => {
      toast.success(done(output, input));
      void client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'employees' });
    },
    onError: (error) => toast.error(error.message),
  });
}

const firstName = (name: string) => name.split(' ')[0];

export const useApprove = () =>
  useAction(
    (id: string) => api.patch<TimeEntry>(`/time-entries/${id}/approve`),
    (entry) => `Approved ${firstName(entry.employeeName)}'s time`,
  );

export const useCorrect = () =>
  useAction(
    ({ id, ...body }: { id: string; clockIn: string; clockOut: string; note: string }) =>
      api.patch<TimeEntry>(`/time-entries/${id}`, body),
    (entry) => `Corrected ${firstName(entry.employeeName)}'s time`,
  );

export interface ShiftInput {
  userId: string;
  plannedStart: string;
  plannedEnd: string;
  location: string;
}

export const useSaveShift = () =>
  useAction(
    ({ id, ...body }: ShiftInput & { id?: string }) =>
      id ? api.patch<Shift>(`/shifts/${id}`, body) : api.post<Shift>('/shifts', body),
    (shift, { id }) => `${id ? 'Saved' : 'Planned'} ${firstName(shift.employeeName)}'s shift`,
  );

export const useCancelShift = () =>
  useAction(
    ({ id, cancelled }: { id: string; cancelled: boolean }) => api.patch<Shift>(`/shifts/${id}`, { cancelled }),
    (shift) => `${shift.cancelledAt ? 'Cancelled' : 'Restored'} ${firstName(shift.employeeName)}'s shift`,
  );

export const useExport = () =>
  useAction(
    (filter: ReportFilter) => api.download(`/reports/export${query({ ...filter })}`),
    () => 'Exported the report as CSV',
  );
