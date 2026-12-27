import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const dashboardApi = vi.hoisted(() => ({
  useOverview: vi.fn(),
  useDashboardChecklists: vi.fn(),
  useDashboardChecklistItems: vi.fn(),
}));

vi.mock('./dashboard-api', () => dashboardApi);

import { ME_KEY } from '@/features/auth/use-auth';

import { DashboardViewPage } from './dashboard-view-page';

const overview = {
  from: '2026-12-01',
  to: '2026-12-17',
  factory: '',
  area: '',
  cell: '',
  rqc: '',
  model: '',
  result: '',
  factories: ['Factory 4'],
  cellOptions: [2],
  areaOptions: ['Assembly'],
  modelOptions: ['ADIZERO BK'],
  rqcOptions: [{ nik: '123', name: 'RQC Test' }],
  factoryContributions: [
    {
      name: 'Factory 4',
      count: 10,
      percentage: 100,
      ok: 8,
      notOk: 2,
      total: 10,
      okPct: 80,
      notOkPct: 20,
    },
  ],
  areaContributions: [
    {
      name: 'Assembly',
      count: 10,
      percentage: 100,
      ok: 8,
      notOk: 2,
      total: 10,
      okPct: 80,
      notOkPct: 20,
    },
  ],
  factoryAreas: [
    {
      factory: 'Factory 4',
      areas: [
        {
          name: 'Assembly',
          count: 10,
          percentage: 100,
          ok: 8,
          notOk: 2,
          total: 10,
          okPct: 80,
          notOkPct: 20,
        },
      ],
    },
  ],
  processDetails: Array.from({ length: 6 }, (_, index) => ({
    area: 'Assembly',
    process: 'Sewing',
    ok: 0,
    notOk: 1,
    total: 1,
    okPct: 0,
    notOkPct: 100,
    checkingQty: 10,
    defects: [{ name: `Defect ${index + 1}`, qty: index + 1, checklistCount: 1 }],
  })),
  summary: { ok: 8, notOk: 2, total: 10, okPct: 80, notOkPct: 20 },
  areas: [],
};

function renderDashboard() {
  const client = new QueryClient();
  client.setQueryData(ME_KEY, null);
  dashboardApi.useOverview.mockImplementation(() => ({
    data: overview,
    isPending: false,
    error: null,
  }));
  dashboardApi.useDashboardChecklists.mockReturnValue({
    data: [],
    isPending: false,
    error: null,
  });
  dashboardApi.useDashboardChecklistItems.mockReturnValue({
    data: [],
    isPending: false,
    error: null,
  });

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardViewPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Dashboard filters', () => {
  it('keeps Factory, Cell, Area, RQC, and result filters active together', () => {
    renderDashboard();

    fireEvent.change(screen.getByLabelText('Factory'), { target: { value: 'Factory 4' } });
    fireEvent.change(screen.getByLabelText('Cell'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'Assembly' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'ADIZERO BK' } });
    fireEvent.change(screen.getByLabelText('Nama RQC'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /^NOT OK/ }));

    expect(dashboardApi.useOverview).toHaveBeenLastCalledWith({
      section: 'CUT_TO_BOX',
      from: '',
      to: '',
      factory: 'Factory 4',
      cell: '2',
      area: 'Assembly',
      rqc: '123',
      model: 'ADIZERO BK',
      result: 'NOT_OK',
    });
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Factory: Factory 4');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Cell 02');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Area: Assembly');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Model: ADIZERO BK');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('RQC: RQC Test');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Hasil: NOT OK');
  });

  it('shows every defect returned by the active dashboard filters with 2-decimal validation rate and auto-opens detail', () => {
    renderDashboard();

    const defectHeading = screen.getByRole('heading', { name: 'Top Defect' });
    const defectList = defectHeading.closest('section')!.querySelector('ol')!;
    expect(defectList.querySelectorAll('li')).toHaveLength(6);
    expect(screen.getAllByText('Defect 6')).toHaveLength(2);
    expect(screen.getByText('60')).toBeTruthy();
    expect(screen.getAllByText('10.00%')).toHaveLength(2);

    expect(screen.getByRole('list', { name: 'Top Factory' }).textContent).toContain('80.00%');
    expect(screen.getByRole('list', { name: 'Top Factory' }).textContent).toContain('20.00%');
    expect(screen.getByRole('list', { name: 'Top Area NOT OK per Factory' }).textContent).toContain(
      '20.00%',
    );

    fireEvent.mouseMove(screen.getByRole('button', { name: /Factory 4 Assembly/ }), {
      clientX: 120,
      clientY: 200,
    });
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toContain('Factory 4 · Assembly');
    expect(tooltip.textContent).toContain('NOT OK: 20.00% (2/10)');
    expect(tooltip.style.left).toBe('134px');
    expect(tooltip.style.top).toBe('186px');

    fireEvent.click(screen.getByRole('button', { name: /Defect 6/ }));
    expect(screen.getByRole('heading', { name: 'Detail Checklist' })).toBeTruthy();
    expect(screen.getByText('Defect Defect 6')).toBeTruthy();
  });

  it('filters factory, area, and NOT OK when clicking a Top Area NOT OK per Factory bar', () => {
    renderDashboard();

    const topAreaList = screen.getByRole('list', { name: 'Top Area NOT OK per Factory' });
    fireEvent.click(topAreaList.querySelector('button')!);

    expect(dashboardApi.useOverview).toHaveBeenLastCalledWith({
      section: 'CUT_TO_BOX',
      from: '',
      to: '',
      factory: 'Factory 4',
      cell: '',
      area: 'Assembly',
      rqc: '',
      model: '',
      result: 'NOT_OK',
    });
    expect(dashboardApi.useDashboardChecklists).toHaveBeenLastCalledWith(
      expect.objectContaining({ factory: 'Factory 4', area: 'Assembly', result: 'NOT_OK' }),
      'NOT_OK',
      undefined,
    );
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Factory: Factory 4');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Area: Assembly');
    expect(screen.getByLabelText('Filter aktif').textContent).toContain('Hasil: NOT OK');
    expect(screen.getByText('Factory 4 · Assembly · NOT OK')).toBeTruthy();
  });

  it('switches dashboard area menu tabs (Cut to Box, Hot Press, Stockfit, Rolling Compound, Inhouse, Incoming Material)', () => {
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'Dashboard RQC Checklist' })).toBeTruthy();
    for (const label of [
      'Cut to Box',
      'Hot Press',
      'Stockfit',
      'Rolling Compound',
      'Inhouse',
      'Incoming Material',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole('button', { name: 'Hot Press' }));
    expect(dashboardApi.useOverview).toHaveBeenLastCalledWith({
      section: 'BOTTOM_HOTPRESS',
      from: '',
      to: '',
      factory: '',
      cell: '',
      area: '',
      rqc: '',
      model: '',
      result: '',
    });
  });
});
