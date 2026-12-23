'use client';

import React, { useState } from 'react';
import {
  Home,
  CalendarCheck,
  Users,
  HeartHandshake,
  LayoutGrid,
  Bell,
  ChevronDown,
  QrCode,
  CheckCircle2,
  Clock,
  MapPin,
  CreditCard,
  BookOpen,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  Wallet,
  Calendar,
  FileText,
  Settings,
  LogOut,
  Copy,
  Check,
  X,
  Music,
  UserCheck,
  Building2,
  Palette,
  AlertTriangle,
  ClipboardCheck,
  Briefcase,
  TrendingUp,
  UserPlus,
} from 'lucide-react';

type RoleKey = 'membro_comum' | 'membro_ativo' | 'lider' | 'admin';
type TabKey = 'inicio' | 'escalas' | 'grupos' | 'agenda' | 'gestao' | 'contribuir' | 'mais';

interface RoleConfig {
  key: RoleKey;
  label: string;
  shortLabel: string;
  userName: string;
  firstName: string;
  initials: string;
  subtitle: string;
}

const ROLES: RoleConfig[] = [
  {
    key: 'membro_comum',
    label: 'Membro Comum',
    shortLabel: 'Comum',
    userName: 'Ana Clara',
    firstName: 'Ana',
    initials: 'AC',
    subtitle: 'Membro • Sem ministérios',
  },
  {
    key: 'membro_ativo',
    label: 'Membro de Ministério',
    shortLabel: 'Ministério',
    userName: 'Lucas Mendes',
    firstName: 'Lucas',
    initials: 'LM',
    subtitle: 'Louvor • Célula Vida & Propósito',
  },
  {
    key: 'lider',
    label: 'Líder de Ministério / Grupo',
    shortLabel: 'Líder',
    userName: 'Lucas Mendes',
    firstName: 'Lucas',
    initials: 'LM',
    subtitle: 'Líder de Louvor & Célula',
  },
  {
    key: 'admin',
    label: 'Administrador / Staff',
    shortLabel: 'Admin',
    userName: 'Pr. Ricardo Alves',
    firstName: 'Ricardo',
    initials: 'RA',
    subtitle: 'Administrador • Staff',
  },
];

interface TenantTheme {
  id: string;
  name: string;
  campus: string;
  accent: string;
  accentSoft: string;
}

const TENANT_THEMES: TenantTheme[] = [
  {
    id: 'oneelo-blue',
    name: 'Comunidade Esperança',
    campus: 'Campus Sede',
    accent: '#2563eb',
    accentSoft: 'rgba(37, 99, 235, 0.12)',
  },
  {
    id: 'emerald',
    name: 'Igreja Vida Nova',
    campus: 'Zona Sul',
    accent: '#059669',
    accentSoft: 'rgba(5, 150, 105, 0.12)',
  },
  {
    id: 'violet',
    name: 'Lagoinha Central',
    campus: 'Sede',
    accent: '#7c3aed',
    accentSoft: 'rgba(124, 58, 237, 0.12)',
  },
  {
    id: 'rose',
    name: 'Igreja do Caminho',
    campus: 'Centro',
    accent: '#be123c',
    accentSoft: 'rgba(190, 18, 60, 0.12)',
  },
];

export default function PrototipoAppPage() {
  const [role, setRole] = useState<RoleKey>('membro_ativo');
  const [activeTab, setActiveTab] = useState<TabKey>('inicio');
  const [selectedTenant, setSelectedTenant] = useState<TenantTheme>(TENANT_THEMES[0]);
  const [escalaConfirmada, setEscalaConfirmada] = useState(false);
  const [cultoConfirmado, setCultoConfirmado] = useState(false);
  const [escalaSubTab, setEscalaSubTab] = useState<'minhas' | 'gerenciar'>('minhas');
  const [chamadaFeita, setChamadaFeita] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showTenantPicker, setShowTenantPicker] = useState(false);
  const [pixCopied, setPixCopied] = useState(false);
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});

  const currentRole = ROLES.find((r) => r.key === role) ?? ROLES[1];

  const handleRoleChange = (nextRole: RoleKey) => {
    setRole(nextRole);
    setActiveTab('inicio');
  };

  const handleCopyPix = () => {
    setPixCopied(true);
    setTimeout(() => setPixCopied(false), 2000);
  };

  const toggleLike = (id: string) => {
    setLikedPosts((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const navTabs: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] =
    role === 'membro_comum'
      ? [
          { key: 'inicio', label: 'Início', icon: Home },
          { key: 'agenda', label: 'Agenda', icon: Calendar },
          { key: 'contribuir', label: 'Contribuir', icon: HeartHandshake },
          { key: 'mais', label: 'Mais', icon: LayoutGrid },
        ]
      : role === 'admin'
        ? [
            { key: 'inicio', label: 'Início', icon: Home },
            { key: 'gestao', label: 'Gestão', icon: Briefcase },
            { key: 'agenda', label: 'Agenda', icon: Calendar },
            { key: 'contribuir', label: 'Contribuir', icon: HeartHandshake },
            { key: 'mais', label: 'Mais', icon: LayoutGrid },
          ]
        : [
            { key: 'inicio', label: 'Início', icon: Home },
            { key: 'escalas', label: 'Escalas', icon: CalendarCheck },
            { key: 'grupos', label: 'Grupos', icon: Users },
            { key: 'contribuir', label: 'Contribuir', icon: HeartHandshake },
            { key: 'mais', label: 'Mais', icon: LayoutGrid },
          ];

  return (
    <div
      className="min-h-screen bg-slate-950 text-slate-900 flex flex-col items-center justify-center p-0 sm:p-6"
      style={
        {
          '--site-accent': selectedTenant.accent,
          '--site-accent-soft': selectedTenant.accentSoft,
        } as React.CSSProperties
      }
    >
      {/* Barra de Controle do Protótipo (Visão/Perfil + Cor do Tenant) */}
      <div className="w-full max-w-[420px] px-3 py-2.5 sm:px-1 sm:mb-2 flex flex-col gap-2 text-xs text-slate-300 bg-slate-900/90 sm:bg-transparent">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-medium text-slate-300">Protótipo PWA (4 Visões)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-slate-400" />
            <div className="flex gap-1">
              {TENANT_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTenant(t)}
                  title={t.name}
                  className={`w-4 h-4 rounded-full border transition-transform ${
                    selectedTenant.id === t.id
                      ? 'border-white scale-110'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: t.accent }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Seletor de Visão / Perfil */}
        <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {ROLES.map((r) => {
            const active = role === r.key;
            return (
              <button
                key={r.key}
                onClick={() => handleRoleChange(r.key)}
                className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold transition truncate ${
                  active ? 'text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                }`}
                style={active ? { backgroundColor: 'var(--site-accent)' } : undefined}
              >
                {r.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Viewport Frame (390px) */}
      <div className="relative w-full sm:w-[390px] h-[calc(100vh-88px)] sm:h-[820px] bg-slate-50 sm:rounded-[44px] sm:border-[8px] sm:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Status Bar simulada (Desktop) */}
        <div className="hidden sm:flex items-center justify-between px-7 pt-3 pb-1.5 bg-white text-[11px] font-semibold text-slate-900 select-none">
          <span>09:41</span>
          <div className="w-24 h-5 bg-slate-900 rounded-full" />
          <div className="flex items-center gap-1.5">
            <span>5G</span>
            <div className="w-5 h-2.5 border border-slate-900 rounded-[3px] p-[1px] flex items-center">
              <div className="w-3.5 h-full bg-slate-900 rounded-[1px]" />
            </div>
          </div>
        </div>

        {/* Header Compacto de App */}
        <header className="bg-white px-4 pt-3 pb-3 border-b border-slate-100 flex items-center justify-between shrink-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setActiveTab('mais')}
              className="relative w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0"
              style={{ backgroundColor: 'var(--site-accent)' }}
            >
              {currentRole.initials}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 leading-none mb-1">
                Olá, {currentRole.firstName}
              </p>
              <button
                onClick={() => setShowTenantPicker(true)}
                className="flex items-center gap-1 text-sm font-bold text-slate-900 truncate active:opacity-70"
              >
                <span className="truncate">{selectedTenant.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowQrModal(true)}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition active:scale-95"
              aria-label="Carteirinha Digital"
            >
              <QrCode className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowNotifications(true)}
              className="relative w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition active:scale-95"
              aria-label="Notificações"
            >
              <Bell className="w-4 h-4" />
              <span
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-white"
                style={{ backgroundColor: 'var(--site-accent)' }}
              />
            </button>
          </div>
        </header>

        {/* Área de Conteúdo Scrollável */}
        <main className="flex-1 overflow-y-auto pb-24 px-4 pt-4 space-y-5">
          {activeTab === 'inicio' && (
            <>
              {/* === VISÃO 4: ADMINISTRADOR / STAFF === */}
              {role === 'admin' && (
                <>
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Visão Executiva
                      </h2>
                      <button
                        onClick={() => setActiveTab('gestao')}
                        className="text-xs font-semibold"
                        style={{ color: 'var(--site-accent)' }}
                      >
                        Abrir Gestão
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => setActiveTab('gestao')}
                        className="bg-white rounded-3xl p-3.5 border border-slate-100 shadow-sm text-left active:scale-95 transition"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="w-8 h-8 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                            <UserPlus className="w-4 h-4" />
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                            Ação
                          </span>
                        </div>
                        <p className="text-xl font-extrabold text-slate-900">7</p>
                        <p className="text-[11px] font-medium text-slate-500">
                          Fichas pendentes
                        </p>
                      </button>

                      <button
                        onClick={() => setActiveTab('gestao')}
                        className="bg-white rounded-3xl p-3.5 border border-slate-100 shadow-sm text-left active:scale-95 transition"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className="w-8 h-8 rounded-2xl flex items-center justify-center"
                            style={{
                              backgroundColor: 'var(--site-accent-soft)',
                              color: 'var(--site-accent)',
                            }}
                          >
                            <Users className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-bold text-emerald-600">+12 mês</span>
                        </div>
                        <p className="text-xl font-extrabold text-slate-900">428</p>
                        <p className="text-[11px] font-medium text-slate-500">Membros ativos</p>
                      </button>

                      <button
                        onClick={() => setActiveTab('gestao')}
                        className="bg-white rounded-3xl p-3.5 border border-slate-100 shadow-sm text-left active:scale-95 transition"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="w-8 h-8 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            <CalendarCheck className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">92% ok</span>
                        </div>
                        <p className="text-xl font-extrabold text-slate-900">14</p>
                        <p className="text-[11px] font-medium text-slate-500">Escalas da semana</p>
                      </button>

                      <button
                        onClick={() => setActiveTab('gestao')}
                        className="bg-white rounded-3xl p-3.5 border border-slate-100 shadow-sm text-left active:scale-95 transition"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="w-8 h-8 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <TrendingUp className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-bold text-emerald-600">+8%</span>
                        </div>
                        <p className="text-xl font-extrabold text-slate-900">R$ 38,4k</p>
                        <p className="text-[11px] font-medium text-slate-500">Entradas do mês</p>
                      </button>
                    </div>
                  </section>

                  {/* Atalho Meu Espaço / Carteirinha */}
                  <section className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center"
                        style={{
                          backgroundColor: 'var(--site-accent-soft)',
                          color: 'var(--site-accent)',
                        }}
                      >
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">Meu Espaço & Carteirinha</p>
                        <p className="text-xs text-slate-500">Acesso rápido ao seu QR e perfil</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowQrModal(true)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-white active:scale-95 transition"
                      style={{ backgroundColor: 'var(--site-accent)' }}
                    >
                      Abrir QR
                    </button>
                  </section>
                </>
              )}

              {/* === VISÃO 1: MEMBRO COMUM === */}
              {role === 'membro_comum' && (
                <>
                  <section>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Próximo Culto / Evento
                      </h2>
                      <button
                        onClick={() => setActiveTab('agenda')}
                        className="text-xs font-semibold"
                        style={{ color: 'var(--site-accent)' }}
                      >
                        Ver agenda
                      </button>
                    </div>

                    <div
                      className="rounded-3xl p-4 text-white shadow-lg relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, var(--site-accent) 0%, #0f172a 140%)`,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-[11px] font-semibold mb-2">
                            <Calendar className="w-3 h-3" />
                            Culto de Domingo
                          </span>
                          <h3 className="text-lg font-bold leading-tight">Culto de Celebração</h3>
                        </div>
                        <div className="bg-white/15 backdrop-blur-sm rounded-2xl px-2.5 py-1.5 text-center shrink-0">
                          <p className="text-[10px] uppercase font-semibold opacity-80">Dom</p>
                          <p className="text-base font-extrabold leading-none">22</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-white/90 mb-4">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 opacity-80" />
                          18h00
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 opacity-80" />
                          {selectedTenant.campus}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setCultoConfirmado(!cultoConfirmado)}
                          className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 ${
                            cultoConfirmado ? 'bg-emerald-500 text-white' : 'bg-white text-slate-900'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {cultoConfirmado ? 'Eu vou!' : 'Confirmar Presença'}
                        </button>
                        <button
                          onClick={() => setActiveTab('agenda')}
                          className="py-2.5 px-3.5 rounded-2xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold transition active:scale-95"
                        >
                          Ver Agenda
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Acesso Rápido (Membro Comum) */}
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                      Acesso Rápido
                    </h2>
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { label: 'Carteirinha', icon: CreditCard, action: () => setShowQrModal(true) },
                        {
                          label: 'PIX / Contribuir',
                          icon: HeartHandshake,
                          action: () => setActiveTab('contribuir'),
                        },
                        { label: 'Agenda', icon: Calendar, action: () => setActiveTab('agenda') },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.label}
                            onClick={item.action}
                            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white border border-slate-100 shadow-sm active:scale-95 transition"
                          >
                            <div
                              className="w-11 h-11 rounded-2xl flex items-center justify-center"
                              style={{
                                backgroundColor: 'var(--site-accent-soft)',
                                color: 'var(--site-accent)',
                              }}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                              {item.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {/* === VISÃO 2 & 3: MEMBRO DE MINISTÉRIO / LÍDER === */}
              {(role === 'membro_ativo' || role === 'lider') && (
                <>
                  {/* Bloco exclusivo do Líder: Pendências da Liderança */}
                  {role === 'lider' && (
                    <section className="space-y-2">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Pendências da Liderança
                      </h2>
                      <div className="bg-amber-50/80 border border-amber-200/80 rounded-3xl p-3.5 space-y-2.5">
                        <button
                          onClick={() => {
                            setEscalaSubTab('gerenciar');
                            setActiveTab('escalas');
                          }}
                          className="w-full flex items-center justify-between text-left bg-white rounded-2xl p-3 shadow-xs active:scale-[0.99] transition"
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              2 recusas na escala de domingo
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Louvor • Toque para cobrir vagas
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-amber-600 shrink-0" />
                        </button>

                        <button
                          onClick={() => setActiveTab('grupos')}
                          className="w-full flex items-center justify-between text-left bg-white rounded-2xl p-3 shadow-xs active:scale-[0.99] transition"
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              Chamada da Célula de hoje
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {chamadaFeita ? 'Chamada já registrada' : 'Célula Vida & Propósito • 20h'}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              chamadaFeita
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {chamadaFeita ? 'Feita' : 'Fazer'}
                          </span>
                        </button>
                      </div>
                    </section>
                  )}

                  {/* Card Hero: Sua Próxima Escala */}
                  <section>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Sua Próxima Escala
                      </h2>
                      <button
                        onClick={() => setActiveTab('escalas')}
                        className="text-xs font-semibold"
                        style={{ color: 'var(--site-accent)' }}
                      >
                        Ver todas
                      </button>
                    </div>

                    <div
                      className="rounded-3xl p-4 text-white shadow-lg relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, var(--site-accent) 0%, #0f172a 140%)`,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-[11px] font-semibold mb-2">
                            <Music className="w-3 h-3" />
                            Ministério de Louvor
                          </span>
                          <h3 className="text-lg font-bold leading-tight">Culto de Celebração</h3>
                        </div>
                        <div className="bg-white/15 backdrop-blur-sm rounded-2xl px-2.5 py-1.5 text-center shrink-0">
                          <p className="text-[10px] uppercase font-semibold opacity-80">Dom</p>
                          <p className="text-base font-extrabold leading-none">22</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-white/90 mb-4">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 opacity-80" />
                          18h00 (Passagem 16h30)
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 opacity-80" />
                          {selectedTenant.campus}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEscalaConfirmada(!escalaConfirmada)}
                          className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 ${
                            escalaConfirmada
                              ? 'bg-emerald-500 text-white'
                              : 'bg-white text-slate-900'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {escalaConfirmada ? 'Presença Confirmada' : 'Confirmar Presença'}
                        </button>
                        <button
                          onClick={() => setShowQrModal(true)}
                          className="py-2.5 px-3.5 rounded-2xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95"
                        >
                          <QrCode className="w-4 h-4" />
                          Check-in
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Resumo do Meu Grupo */}
                  <section className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center"
                        style={{
                          backgroundColor: 'var(--site-accent-soft)',
                          color: 'var(--site-accent)',
                        }}
                      >
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">Célula Vida & Propósito</p>
                        <p className="text-xs text-slate-500">Quintas • 20h • Jardim Paulista</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab('grupos')}
                      className="text-xs font-bold flex items-center gap-0.5"
                      style={{ color: 'var(--site-accent)' }}
                    >
                      Abrir <ChevronRight className="w-4 h-4" />
                    </button>
                  </section>

                  {/* Ações Rápidas */}
                  <section>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                      Acesso Rápido
                    </h2>
                    <div className="grid grid-cols-4 gap-2.5">
                      {[
                        { label: 'Carteirinha', icon: CreditCard, action: () => setShowQrModal(true) },
                        {
                          label: 'PIX / Dízimo',
                          icon: HeartHandshake,
                          action: () => setActiveTab('contribuir'),
                        },
                        { label: 'Meu Grupo', icon: Users, action: () => setActiveTab('grupos') },
                        { label: 'Repertório', icon: BookOpen, action: () => setActiveTab('escalas') },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.label}
                            onClick={item.action}
                            className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white border border-slate-100 shadow-sm active:scale-95 transition"
                          >
                            <div
                              className="w-11 h-11 rounded-2xl flex items-center justify-center"
                              style={{
                                backgroundColor: 'var(--site-accent-soft)',
                                color: 'var(--site-accent)',
                              }}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                              {item.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {/* Mural da Igreja (Comum a todas as visões) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Mural da Igreja
                  </h2>
                  <span className="text-[11px] text-slate-400">Hoje</span>
                </div>

                {[
                  {
                    id: 'post-1',
                    tag: 'Evento',
                    title: 'Conferência de Jovens — Inscrições Abertas',
                    body: 'Garanta sua vaga para os dias 14 e 15 de novembro. Lote promocional disponível até domingo.',
                    time: 'Há 2 horas',
                    likes: 24,
                  },
                  {
                    id: 'post-2',
                    tag: 'Aviso',
                    title: 'Mutirão de Ação Social no Bairro',
                    body: 'Neste sábado às 09h estaremos distribuindo cestas básicas. Ponto de encontro: estacionamento da sede.',
                    time: 'Ontem',
                    likes: 41,
                  },
                ].map((post) => {
                  const isLiked = !!likedPosts[post.id];
                  return (
                    <article
                      key={post.id}
                      className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide"
                          style={{
                            backgroundColor: 'var(--site-accent-soft)',
                            color: 'var(--site-accent)',
                          }}
                        >
                          {post.tag}
                        </span>
                        <span className="text-[11px] text-slate-400">{post.time}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">{post.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{post.body}</p>
                      <div className="pt-1 flex items-center justify-between border-t border-slate-50">
                        <button
                          onClick={() => toggleLike(post.id)}
                          className="flex items-center gap-1.5 text-xs font-semibold transition active:scale-95"
                          style={{ color: isLiked ? 'var(--site-accent)' : '#64748b' }}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{post.likes + (isLiked ? 1 : 0)} Amém</span>
                        </button>
                        <button
                          className="text-xs font-semibold flex items-center gap-0.5"
                          style={{ color: 'var(--site-accent)' }}
                        >
                          Detalhes <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </section>
            </>
          )}

          {/* === ABA: ESCALAS (Membro de Ministério & Líder) === */}
          {activeTab === 'escalas' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {role === 'lider' ? 'Escalas do Ministério' : 'Minhas Escalas'}
                </h2>
                <p className="text-xs text-slate-500">
                  {role === 'lider'
                    ? 'Alterne entre suas escalas e a gestão da equipe.'
                    : 'Acompanhe seus próximos compromissos e confirmações.'}
                </p>
              </div>

              {role === 'lider' && (
                <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-2xl">
                  <button
                    onClick={() => setEscalaSubTab('minhas')}
                    className={`py-2 rounded-xl text-xs font-bold transition ${
                      escalaSubTab === 'minhas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Minhas Escalas
                  </button>
                  <button
                    onClick={() => setEscalaSubTab('gerenciar')}
                    className={`py-2 rounded-xl text-xs font-bold transition ${
                      escalaSubTab === 'gerenciar'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Gerenciar Equipe
                  </button>
                </div>
              )}

              {role === 'lider' && escalaSubTab === 'gerenciar' ? (
                <div className="space-y-3">
                  <div className="bg-amber-50 border border-amber-200 rounded-3xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-800">
                        Culto de Celebração • Dom 18h
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 text-[10px] font-bold">
                        2 recusas
                      </span>
                    </div>
                    <p className="text-xs text-amber-900/80">
                      Vagas abertas: <strong>Bateria</strong> e <strong>Backing Vocal</strong>.
                    </p>
                    <button
                      className="w-full py-2.5 rounded-2xl text-xs font-bold text-white active:scale-95 transition"
                      style={{ backgroundColor: 'var(--site-accent)' }}
                    >
                      Convidar Substituto
                    </button>
                  </div>

                  <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-900">Culto de Oração • Qua 19h30</p>
                      <p className="text-xs text-slate-500">5 de 5 voluntários confirmados</p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                      Completa
                    </span>
                  </div>
                </div>
              ) : (
                [
                  {
                    title: 'Culto de Celebração',
                    ministry: 'Louvor • Violão',
                    date: 'Dom, 22 Out • 18h00',
                    status: escalaConfirmada ? 'Confirmado' : 'Pendente',
                    confirmed: escalaConfirmada,
                  },
                  {
                    title: 'Culto de Oração',
                    ministry: 'Mídia • Projeção',
                    date: 'Qua, 25 Out • 19h30',
                    status: 'Confirmado',
                    confirmed: true,
                  },
                  {
                    title: 'Ensaio Geral',
                    ministry: 'Louvor • Equipe B',
                    date: 'Sáb, 28 Out • 15h00',
                    status: 'Confirmado',
                    confirmed: true,
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-slate-400">{item.date}</p>
                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-500">{item.ministry}</p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        item.confirmed
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))
              )}
            </section>
          )}

          {/* === ABA: GRUPOS (Membro de Ministério & Líder) === */}
          {activeTab === 'grupos' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Meus Grupos</h2>
                <p className="text-xs text-slate-500">Pequenos grupos, células e conexões.</p>
              </div>

              <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor: 'var(--site-accent-soft)',
                      color: 'var(--site-accent)',
                    }}
                  >
                    Célula Ativa
                  </span>
                  <span className="text-xs text-slate-400">Quintas • 20h</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">Célula Vida & Propósito</h3>
                <p className="text-xs text-slate-600">
                  Líderes: Lucas & Mariana • Bairro Jardim Paulista (14 participantes)
                </p>
                <div className="flex gap-2 pt-1">
                  {role === 'lider' ? (
                    <button
                      onClick={() => setChamadaFeita(!chamadaFeita)}
                      className="flex-1 py-2.5 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-1.5 transition active:scale-95"
                      style={{
                        backgroundColor: chamadaFeita ? '#059669' : 'var(--site-accent)',
                      }}
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      {chamadaFeita ? 'Chamada Registrada' : 'Fazer Chamada'}
                    </button>
                  ) : (
                    <button
                      className="flex-1 py-2.5 rounded-2xl text-xs font-bold text-white transition active:scale-95"
                      style={{ backgroundColor: 'var(--site-accent)' }}
                    >
                      Confirmar Presença
                    </button>
                  )}
                  <button className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-slate-100 text-slate-700">
                    Chat
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* === ABA: AGENDA (Membro Comum & Admin) === */}
          {activeTab === 'agenda' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Agenda da Igreja</h2>
                <p className="text-xs text-slate-500">Cultos, eventos e programações abertas.</p>
              </div>

              {[
                {
                  title: 'Culto de Celebração',
                  date: 'Dom, 22 Out • 18h00',
                  place: selectedTenant.campus,
                  tag: 'Culto',
                },
                {
                  title: 'Culto de Oração & Palavra',
                  date: 'Qua, 25 Out • 19h30',
                  place: selectedTenant.campus,
                  tag: 'Culto',
                },
                {
                  title: 'Conferência de Jovens',
                  date: '14 e 15 Nov • 19h00',
                  place: 'Auditório Principal',
                  tag: 'Evento',
                },
              ].map((ev, i) => (
                <div
                  key={i}
                  className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span
                      className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
                      style={{
                        backgroundColor: 'var(--site-accent-soft)',
                        color: 'var(--site-accent)',
                      }}
                    >
                      {ev.tag}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">{ev.title}</h3>
                    <p className="text-xs text-slate-500">
                      {ev.date} • {ev.place}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              ))}
            </section>
          )}

          {/* === ABA: GESTÃO (Hub Mobile do Admin) === */}
          {activeTab === 'gestao' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Hub de Gestão</h2>
                <p className="text-xs text-slate-500">
                  Módulos administrativos adaptados para uso rápido no celular.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Membros', desc: '428 ativos • 7 pendentes', icon: UserCheck },
                  { label: 'Agenda', desc: '12 eventos no mês', icon: Calendar },
                  { label: 'Escalas', desc: '14 escalas ativas', icon: CalendarCheck },
                  { label: 'Financeiro', desc: 'R$ 38,4k entradas', icon: Wallet },
                  { label: 'Ministérios', desc: '9 ministérios ativos', icon: Building2 },
                  { label: 'Configurações', desc: 'Site, App e Permissões', icon: Settings },
                ].map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.label}
                      className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm text-left space-y-2.5 active:scale-95 transition"
                    >
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center"
                        style={{
                          backgroundColor: 'var(--site-accent-soft)',
                          color: 'var(--site-accent)',
                        }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{mod.label}</p>
                        <p className="text-[11px] text-slate-500 leading-tight mt-0.5">{mod.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* === ABA: CONTRIBUIR === */}
          {activeTab === 'contribuir' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Contribuir</h2>
                <p className="text-xs text-slate-500">Dízimos, ofertas e campanhas da igreja.</p>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm space-y-4 text-center">
                <div
                  className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--site-accent-soft)',
                    color: 'var(--site-accent)',
                  }}
                >
                  <HeartHandshake className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Chave PIX Oficial</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedTenant.name}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-slate-700 truncate">
                    pix@comunidadeesperanca.org.br
                  </span>
                  <button
                    onClick={handleCopyPix}
                    className="ml-2 px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1 shrink-0 transition active:scale-95"
                    style={{ backgroundColor: 'var(--site-accent)' }}
                  >
                    {pixCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {pixCopied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-600">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">Histórico de Contribuições</p>
                    <p className="text-xs text-slate-500">Recibos e extrato anual</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </section>
          )}

          {/* === ABA: MAIS / PERFIL === */}
          {activeTab === 'mais' && (
            <section className="space-y-5">
              {/* Card de Perfil */}
              <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-sm flex items-center gap-3.5">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center text-white font-bold text-lg shrink-0"
                  style={{ backgroundColor: 'var(--site-accent)' }}
                >
                  {currentRole.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-bold text-slate-900 truncate">
                    {currentRole.userName}
                  </h2>
                  <p className="text-xs text-slate-500 truncate">{currentRole.subtitle}</p>
                  <button
                    onClick={() => setShowQrModal(true)}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold"
                    style={{ color: 'var(--site-accent)' }}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Abrir Carteirinha Digital
                  </button>
                </div>
              </div>

              {/* Grupo: Minha Vida na Igreja */}
              <div className="space-y-1.5">
                <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Minha Vida na Igreja
                </p>
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm divide-y divide-slate-100 overflow-hidden">
                  {[
                    ...(role !== 'membro_comum'
                      ? [{ label: 'Minhas Escalas', icon: CalendarCheck, badge: '3' }]
                      : []),
                    { label: 'Minhas Contribuições', icon: HeartHandshake },
                    ...(role !== 'membro_comum' ? [{ label: 'Meus Grupos', icon: Users }] : []),
                    { label: 'Central de Documentos', icon: FileText },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 active:bg-slate-100 transition"
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="w-5 h-5 text-slate-500" />
                          <span className="text-sm font-medium text-slate-800">{item.label}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.badge && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[11px] font-bold text-white"
                              style={{ backgroundColor: 'var(--site-accent)' }}
                            >
                              {item.badge}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Grupo: Gestão & Liderança (visível para Líder e Admin) */}
              {(role === 'lider' || role === 'admin') && (
                <div className="space-y-1.5">
                  <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Gestão & Liderança
                  </p>
                  <div className="bg-white rounded-3xl border border-slate-100 shadow-sm divide-y divide-slate-100 overflow-hidden">
                    {[
                      ...(role === 'admin'
                        ? [
                            { label: 'Membros', icon: UserCheck },
                            { label: 'Ministérios', icon: Building2 },
                          ]
                        : []),
                      { label: 'Agenda da Igreja', icon: Calendar },
                      ...(role === 'admin'
                        ? [
                            { label: 'Financeiro', icon: Wallet },
                            { label: 'Configurações', icon: Settings },
                          ]
                        : []),
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 active:bg-slate-100 transition"
                        >
                          <div className="flex items-center gap-3">
                            <Icon className="w-5 h-5 text-slate-500" />
                            <span className="text-sm font-medium text-slate-800">{item.label}</span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sair */}
              <button className="w-full bg-white rounded-3xl px-4 py-3.5 border border-slate-100 shadow-sm flex items-center justify-center gap-2 text-sm font-bold text-rose-600 active:scale-[0.99] transition">
                <LogOut className="w-4 h-4" />
                Sair da conta
              </button>
            </section>
          )}
        </main>

        {/* Bottom Navigation Bar (Dinâmica por Perfil) */}
        <nav className="absolute bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 pt-2 pb-5 sm:pb-6 flex items-center justify-around z-20">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className="flex flex-col items-center gap-1 min-w-[60px] py-1 active:scale-90 transition"
              >
                <div
                  className="px-3.5 py-1 rounded-full transition-colors"
                  style={
                    isActive
                      ? { backgroundColor: 'var(--site-accent-soft)', color: 'var(--site-accent)' }
                      : { color: '#64748b' }
                  }
                >
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.8} />
                </div>
                <span
                  className={`text-[10px] font-semibold ${isActive ? 'font-bold' : 'text-slate-500'}`}
                  style={isActive ? { color: 'var(--site-accent)' } : undefined}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Modal Carteirinha Digital / QR */}
        {showQrModal && (
          <div className="absolute inset-0 z-30 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="bg-white w-full rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5" style={{ color: 'var(--site-accent)' }} />
                  <h3 className="text-base font-bold text-slate-900">Carteirinha Digital</h3>
                </div>
                <button
                  onClick={() => setShowQrModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-slate-50 rounded-2xl p-6 flex flex-col items-center gap-3 border border-slate-100">
                <div className="w-36 h-36 bg-white rounded-2xl p-3 shadow-sm border border-slate-200 flex items-center justify-center">
                  <QrCode className="w-28 h-28 text-slate-900" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-slate-900">{currentRole.userName}</p>
                  <p className="text-xs text-slate-500">
                    {selectedTenant.name} • {currentRole.label}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sheet de Notificações */}
        {showNotifications && (
          <div className="absolute inset-0 z-30 bg-slate-900/50 backdrop-blur-xs flex items-end">
            <div className="bg-white w-full rounded-t-3xl p-5 space-y-4 shadow-2xl max-h-[70%] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">Notificações</h3>
                <button
                  onClick={() => setShowNotifications(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                {[
                  {
                    title: 'Nova escala publicada',
                    desc: 'Você foi escalado para o Culto de Celebração (Dom, 22 Out).',
                    time: '15m atrás',
                  },
                  {
                    title: 'Célula Vida & Propósito',
                    desc: 'Lembrete: encontro nesta quinta às 20h.',
                    time: '3h atrás',
                  },
                ].map((n, i) => (
                  <div key={i} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-bold text-slate-900">{n.title}</p>
                      <span className="text-[10px] text-slate-400">{n.time}</span>
                    </div>
                    <p className="text-xs text-slate-600">{n.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Seletor de Igreja / Tenant */}
        {showTenantPicker && (
          <div className="absolute inset-0 z-30 bg-slate-900/50 backdrop-blur-xs flex items-end">
            <div className="bg-white w-full rounded-t-3xl p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-base font-bold text-slate-900">
                  Alternar Igreja (Demo Tenant)
                </h3>
                <button
                  onClick={() => setShowTenantPicker(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {TENANT_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setSelectedTenant(t);
                    setShowTenantPicker(false);
                  }}
                  className="w-full p-3.5 rounded-2xl border border-slate-100 flex items-center justify-between hover:bg-slate-50 transition"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-4 h-4 rounded-full" style={{ backgroundColor: t.accent }} />
                    <div className="text-left">
                      <p className="text-sm font-bold text-slate-900">{t.name}</p>
                      <p className="text-xs text-slate-500">{t.campus}</p>
                    </div>
                  </div>
                  {selectedTenant.id === t.id && (
                    <Check className="w-4 h-4" style={{ color: t.accent }} />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
