import { Routes } from '@angular/router';
import { adminGuard, approvedGuard, configuredGuard, guestGuard } from './core/guards';

export const routes: Routes = [
  { path: 'setup', loadComponent: () => import('./pages/setup').then((m) => m.SetupPage) },
  {
    path: 'login',
    canActivate: [configuredGuard, guestGuard],
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
  },
  {
    path: 'join/:token',
    canActivate: [configuredGuard],
    loadComponent: () => import('./pages/join').then((m) => m.JoinPage),
  },
  {
    path: 'pending',
    canActivate: [configuredGuard],
    loadComponent: () => import('./pages/pending').then((m) => m.PendingPage),
  },
  {
    path: '',
    canActivate: [approvedGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', loadComponent: () => import('./pages/home').then((m) => m.HomePage) },
      {
        path: 'shabtzak',
        loadComponent: () => import('./pages/shabtzak-list').then((m) => m.ShabtzakListPage),
      },
      {
        path: 'shabtzak/:id',
        loadComponent: () => import('./pages/shabtzak-editor').then((m) => m.ShabtzakEditorPage),
      },
      {
        path: 'equipment',
        loadComponent: () => import('./pages/equipment').then((m) => m.EquipmentPage),
      },
      {
        path: 'my-gear',
        loadComponent: () => import('./pages/my-gear').then((m) => m.MyGearPage),
      },
      {
        path: 'platoon',
        loadComponent: () => import('./pages/platoon').then((m) => m.PlatoonPage),
      },
      {
        path: 'soldiers',
        loadComponent: () => import('./pages/soldiers').then((m) => m.SoldiersPage),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/admin').then((m) => m.AdminPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
