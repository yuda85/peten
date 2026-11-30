import { inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

/** Thin helper: Supabase query + Hebrew error toast. Call inside an injection context. */
export function useDb() {
  const sb = inject(SupabaseService).client;
  const toast = inject(ToastService);

  async function run<T>(
    q: PromiseLike<{ data: T | null; error: { message: string } | null }>,
    okMsg?: string,
  ): Promise<T | null> {
    const { data, error } = await q;
    if (error) {
      const m = /duplicate key/i.test(error.message)
        ? 'כבר קיים רשומה עם ערך זהה'
        : /row-level security|permission/i.test(error.message)
          ? 'אין לך הרשאה לפעולה הזו'
          : error.message;
      toast.error(m);
      return null;
    }
    if (okMsg) toast.ok(okMsg);
    return data;
  }

  return { sb, run, toast };
}
