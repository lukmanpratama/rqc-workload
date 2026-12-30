import { createBrowserRouter, Navigate } from 'react-router';

import { AppLayout } from '@/app/layouts/app-layout';
import { AdminLayout } from '@/features/admin/admin-layout';
import { ChecklistsPage } from '@/features/admin/checklists-page';
import { FindingsPage } from '@/features/admin/findings-page';
import { MdCalibrationReportPage } from '@/features/admin/md-calibration-report-page';
import {
  DefectMasterPage,
  PoMasterPage,
  PointMasterPage,
  UserMasterPage,
} from '@/features/admin/master-pages';
import { UnavailablePage } from '@/components/feedback/unavailable-page';
import { LoginPage } from '@/features/auth/login-page';
import { ProfilePage } from '@/features/auth/profile-page';
import { RequireAuth } from '@/features/auth/require-auth';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { DashboardViewPage } from '@/features/dashboard-view/dashboard-view-page';
import { HomePage } from '@/features/dashboard/home-page';
import { ChecklistDetailPage } from '@/features/history/checklist-detail-page';
import { HistoryPage } from '@/features/history/history-page';
import { MdCalibrationPage } from '@/features/md-calibration/md-calibration-page';
import { MdMachineImportPage } from '@/features/md-calibration/md-machine-import-page';
import { WorkloadPage } from '@/features/workload/workload-page';

export const router = createBrowserRouter([
  { path: 'login', element: <LoginPage /> },
  { path: 'reset-password', element: <ResetPasswordPage /> },
  { path: 'dashboard', element: <DashboardViewPage /> },
  {
    element: <RequireAuth role={['ADMIN', 'SPV']} />,
    children: [
      {
        path: 'admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="checklists" replace /> },
          { path: 'checklists', element: <ChecklistsPage /> },
          { path: 'findings', element: <FindingsPage /> },
          { path: 'md-calibrations', element: <MdCalibrationReportPage /> },
          {
            element: <RequireAuth role="ADMIN" />,
            children: [
              { path: 'po', element: <PoMasterPage /> },
              { path: 'defects', element: <DefectMasterPage /> },
              { path: 'points', element: <PointMasterPage /> },
              { path: 'users', element: <UserMasterPage /> },
              { path: 'md-machines', element: <MdMachineImportPage /> },
            ],
          },
        ],
      },
    ],
  },
  {
    element: <RequireAuth role={['RQC', 'SPV']} />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage />, handle: { title: 'Home' } },
          {
            element: <RequireAuth role="RQC" />,
            children: [
              {
                path: 'workload',
                element: <WorkloadPage />,
                handle: { title: 'RQC Cut to Box', backTo: '/' },
              },
              {
                path: 'md-calibration',
                element: <MdCalibrationPage />,
                handle: { title: 'MD Calibration', backTo: '/' },
              },
              {
                path: 'history',
                element: <HistoryPage />,
                handle: { title: 'History' },
              },
              {
                path: 'history/:id',
                element: <ChecklistDetailPage />,
                handle: { title: 'Detail Checklist', backTo: '/history' },
              },
            ],
          },
          {
            path: 'profile',
            element: <ProfilePage />,
            handle: { title: 'Profile' },
          },
          {
            path: '*',
            handle: { title: 'Tidak ditemukan' },
            element: (
              <UnavailablePage
                title="Halaman tidak ditemukan"
                note="Pilih menu untuk melanjutkan."
              />
            ),
          },
        ],
      },
    ],
  },
]);
