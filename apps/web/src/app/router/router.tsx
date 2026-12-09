import { createBrowserRouter } from 'react-router';

import { AppLayout } from '@/app/layouts/app-layout';
import { UnavailablePage } from '@/components/feedback/unavailable-page';
import { LoginPage } from '@/features/auth/login-page';
import { ProfilePage } from '@/features/auth/profile-page';
import { RequireAuth } from '@/features/auth/require-auth';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { HomePage } from '@/features/dashboard/home-page';
import { ChecklistDetailPage } from '@/features/history/checklist-detail-page';
import { HistoryPage } from '@/features/history/history-page';
import { WorkloadPage } from '@/features/workload/workload-page';

export const router = createBrowserRouter([
  { path: 'login', element: <LoginPage /> },
  { path: 'reset-password', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage />, handle: { title: 'Home' } },
          {
            path: 'workload',
            element: <WorkloadPage />,
            handle: { title: 'RQC Workload', backTo: '/' },
          },
          { path: 'history', element: <HistoryPage />, handle: { title: 'History' } },
          {
            path: 'history/:id',
            element: <ChecklistDetailPage />,
            handle: { title: 'Detail Checklist', backTo: '/history' },
          },
          { path: 'profile', element: <ProfilePage />, handle: { title: 'Profile' } },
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
