'use client';

import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  async function handleLogout() {
    try {
      await api.post('/api/auth/logout', {});
    } finally {
      router.push('/admin/login');
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-[#071536] border-b border-blue-900/70 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-white font-bold text-lg tracking-tight">One Elo</span>
          <span className="text-sky-200 text-xs font-medium px-2.5 py-0.5 bg-[#0f2f73] rounded-full border border-blue-700/80">
            Super Admin
          </span>
        </div>
        <button
          onClick={handleLogout}
          className="text-blue-200 hover:text-white text-sm font-medium transition"
        >
          Sair
        </button>
      </header>

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        {children}
      </main>
    </div>
  );
}
