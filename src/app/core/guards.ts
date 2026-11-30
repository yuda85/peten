import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

export const configuredGuard: CanActivateFn = () => {
  const ok = inject(SupabaseService).configured;
  return ok || inject(Router).parseUrl('/setup');
};

export const approvedGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!inject(SupabaseService).configured) return router.parseUrl('/setup');
  await auth.ready;
  if (!auth.loggedIn()) return router.parseUrl('/login');
  if (!auth.isApproved()) return router.parseUrl('/pending');
  return true;
};

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.ready;
  return auth.isAdmin() || inject(Router).parseUrl('/');
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.ready;
  return !auth.loggedIn() || inject(Router).parseUrl('/');
};
