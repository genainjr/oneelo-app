'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Save,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  useAdmin,
  type CreateTenantPayload,
  type CreateTenantUserPayload,
  type CreateTenantUserResponse,
  type UpdateTenantPayload,
} from '@/hooks/use-admin';
import { WelcomeActivationModal } from '@/components/app/welcome-activation-modal';
import type {
  AdminLeadsResponse,
  AdminPlatformConfig,
  LeadOrigin,
  LeadStatus,
  Plano,
  Tenant,
  TenantOrigin,
} from '@/types';
import { HttpError } from '@/lib/api';
import {
  DEFAULT_PLAN_MEMBER_LIMITS,
  PLAN_LABELS,
  buildCommercialWhatsappUrl,
  getPlanLabel,
} from '@/lib/plans-catalog';
import { isReservedSlug, RESERVED_SLUG_ERROR_MESSAGE } from '@/lib/reserved-slugs';
import { IMAGE_UPLOAD_ACCEPT, validateImageFile } from '@/lib/image-upload';
import { ModalShell, ModalError, ModalFooter } from '@/components/app/modal-shell';
import {
  InputField,
  PasswordField,
  SelectField,
  TextareaField,
} from '@/components/app/form-field';
import { DataTable, type Column } from '@/components/app/data-table';
import { ImageUploadPanel } from '@/components/app/image-upload-panel';

const PLANO_COLORS: Record<Plano, string> = {
  GRATUITO: 'bg-gray-100 text-gray-700',
  BASICO: 'bg-blue-100 text-blue-700',
  PROFISSIONAL: 'bg-purple-100 text-purple-700',
};

const ORIGIN_LABELS: Record<TenantOrigin, string> = {
  SELF_SERVICE: 'Self-Service',
  SUPER_ADMIN: 'Super Admin',
};

const ORIGIN_COLORS: Record<TenantOrigin, string> = {
  SELF_SERVICE: 'bg-sky-100 text-sky-800',
  SUPER_ADMIN: 'bg-slate-100 text-slate-700',
};

const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NOVO: 'Novo',
  CONTATADO: 'Contatado',
  CONVERTIDO: 'Convertido',
};

const LEAD_STATUS_COLORS: Record<LeadStatus, string> = {
  NOVO: 'bg-amber-100 text-amber-800',
  CONTATADO: 'bg-blue-100 text-blue-800',
  CONVERTIDO: 'bg-emerald-100 text-emerald-800',
};

const LEAD_ORIGIN_LABELS: Record<LeadOrigin, string> = {
  LANDING: 'Landing Page',
  UPGRADE_DASHBOARD: 'Upgrade Dashboard',
};

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${color}`}>
      {label}
    </span>
  );
}

async function triggerRevalidate(payload: { slug?: string; scope?: 'platform-contact' }) {
  try {
    await fetch('/api/site/revalidate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Revalidação best-effort
  }
}

// ─── Modal Criar Tenant ────────────────────────────────────────────────────────

function CreateTenantModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { createTenant, uploadTenantLogo } = useAdmin();
  const [form, setForm] = useState<CreateTenantPayload>({
    nome: '',
    slug: '',
    plano: 'GRATUITO',
    email: '',
    telefone: '',
    idioma: 'pt-BR',
    adminNome: '',
    adminEmail: '',
    adminSenha: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoError, setLogoError] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (logoPreview?.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  function set(key: keyof CreateTenantPayload, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function slugify(str: string) {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function handleNomeChange(v: string) {
    set('nome', v);
    if (!form.slug || form.slug === slugify(form.nome)) {
      set('slug', slugify(v));
    }
  }

  function openLogoPicker() {
    logoInputRef.current?.click();
  }

  function handleLogoSelected(file: File | undefined) {
    if (!file) return;
    setLogoError('');
    const validationError = validateImageFile(file);
    if (validationError) {
      setLogoError(validationError);
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  function clearSelectedLogo() {
    setLogoFile(null);
    setLogoPreview(null);
    setLogoError('');
    if (logoInputRef.current) {
      logoInputRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLogoError('');
    setLoading(true);
    try {
      if (isReservedSlug(form.slug)) {
        setError(RESERVED_SLUG_ERROR_MESSAGE);
        return;
      }
      const payload: CreateTenantPayload = {
        ...form,
        email: form.email?.trim() || undefined,
        telefone: form.telefone?.trim() || undefined,
      };
      const created = await createTenant(payload);
      if (logoFile && created.tenant?.id) {
        await uploadTenantLogo(created.tenant.id, logoFile);
      }
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof HttpError ? err.message : 'Erro ao criar tenant.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ModalShell
      isOpen
      title="Novo Tenant"
      onClose={onClose}
      size="lg"
      footer={
        <ModalFooter form="create-tenant-form" onCancel={onClose} loading={loading} />
      }
    >
      <form id="create-tenant-form" onSubmit={handleSubmit}>
        <div className="space-y-4 p-6">
          <ModalError message={error} />

          <div>
            <input
              ref={logoInputRef}
              type="file"
              accept={IMAGE_UPLOAD_ACCEPT}
              className="hidden"
              onChange={(event) => handleLogoSelected(event.target.files?.[0])}
            />
            <ImageUploadPanel
              title="Logo da igreja"
              description="Opcional. A logo será enviada depois que o tenant for criado."
              imageUrl={logoPreview}
              fallbackName={form.nome || 'Igreja'}
              alt={form.nome || 'Logo da igreja'}
              uploading={loading && !!logoFile}
              disabled={loading}
              removeDisabled={!logoFile}
              onUploadClick={openLogoPicker}
              onRemoveClick={clearSelectedLogo}
            />
          </div>

          {logoError && (
            <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {logoError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Nome da Igreja"
              required
              value={form.nome}
              onChange={(e) => handleNomeChange(e.target.value)}
              placeholder="Igreja Exemplo"
            />
            <InputField
              label="Slug (URL)"
              required
              value={form.slug}
              onChange={(e) =>
                set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
              }
              placeholder="igreja-exemplo"
              pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
              error={
                form.slug && isReservedSlug(form.slug) ? RESERVED_SLUG_ERROR_MESSAGE : null
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Plano"
              value={form.plano}
              onChange={(e) => set('plano', e.target.value as Plano)}
            >
              <option value="GRATUITO">Gratuito (até 50 membros)</option>
              <option value="BASICO">Essencial (até 200 membros)</option>
              <option value="PROFISSIONAL">Profissional (ilimitado)</option>
            </SelectField>
            <SelectField
              label="Idioma padrão"
              value={form.idioma}
              onChange={(e) => set('idioma', e.target.value)}
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="pt-PT">Português (Portugal)</option>
              <option value="en-US">English (US)</option>
            </SelectField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="E-mail de contato"
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="pastor@igreja.com"
            />
            <InputField
              label="Telefone"
              value={form.telefone}
              onChange={(e) => set('telefone', e.target.value)}
              placeholder="(11) 99999-9999"
            />
          </div>

          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
              Usuário Administrador
            </p>
            <div className="space-y-3">
              <InputField
                label="Nome"
                required
                value={form.adminNome}
                onChange={(e) => set('adminNome', e.target.value)}
                placeholder="Pastor João"
              />
              <div className="grid grid-cols-2 gap-3">
                <InputField
                  label="E-mail"
                  type="email"
                  required
                  value={form.adminEmail}
                  onChange={(e) => set('adminEmail', e.target.value)}
                  placeholder="admin@igreja.com"
                />
                <PasswordField
                  label="Senha"
                  required
                  minLength={6}
                  value={form.adminSenha}
                  onChange={(e) => set('adminSenha', e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

// ─── Modal Editar Tenant ──────────────────────────────────────────────────────

function EditTenantModal({
  tenant,
  onClose,
  onSuccess,
}: {
  tenant: Tenant;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { updateTenant, uploadTenantLogo, removeTenantLogo } = useAdmin();
  const [form, setForm] = useState<UpdateTenantPayload>({
    nome: tenant.nome,
    slug: tenant.slug,
    plano: tenant.plano,
    limiteMembros: tenant.limiteMembros ?? DEFAULT_PLAN_MEMBER_LIMITS[tenant.plano],
    ativo: tenant.ativo,
    email: tenant.email ?? '',
    telefone: tenant.telefone ?? '',
    idioma: tenant.idioma ?? 'pt-BR',
    billingProfile: {
      document: tenant.billingProfile?.document ?? '',
      legalName: tenant.billingProfile?.legalName ?? '',
      billingEmail: tenant.billingProfile?.billingEmail ?? '',
      phone: tenant.billingProfile?.phone ?? '',
      address: tenant.billingProfile?.address ?? '',
      legalRepresentativeName: tenant.billingProfile?.legalRepresentativeName ?? '',
      legalRepresentativeCpf: tenant.billingProfile?.legalRepresentativeCpf ?? '',
    },
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(tenant.logoUrl ?? null);
  const [selectedLogo, setSelectedLogo] = useState<File | null>(null);
  const [logoRemovalPending, setLogoRemovalPending] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [logoLoading, setLogoLoading] = useState(false);
  const [logoRemoving, setLogoRemoving] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (logoPreview?.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  function set(key: keyof UpdateTenantPayload, value: unknown) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function setBilling(
    key: keyof NonNullable<UpdateTenantPayload['billingProfile']>,
    value: string,
  ) {
    setForm((prev) => ({
      ...prev,
      billingProfile: {
        ...prev.billingProfile,
        [key]: value,
      },
    }));
  }

  function handlePlanChange(nextPlano: Plano) {
    setForm((prev) => ({
      ...prev,
      plano: nextPlano,
      limiteMembros: DEFAULT_PLAN_MEMBER_LIMITS[nextPlano],
    }));
  }

  function openLogoPicker() {
    logoInputRef.current?.click();
  }

  function handleLogoSelected(file: File | undefined) {
    if (!file) return;
    setLogoError('');
    const validationError = validateImageFile(file);
    if (validationError) {
      setLogoError(validationError);
      return;
    }
    if (logoPreview?.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    setSelectedLogo(file);
    setLogoPreview(URL.createObjectURL(file));
    setLogoRemovalPending(false);
  }

  function handleRemoveLogo() {
    setLogoError('');
    if (logoPreview?.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    setSelectedLogo(null);
    setLogoPreview(null);
    setLogoRemovalPending(Boolean(tenant.logoUrl));
    if (logoInputRef.current) logoInputRef.current.value = '';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (
        tenant.billingManaged &&
        form.plano &&
        form.plano !== tenant.plano &&
        !window.confirm(
          'Esta igreja possui assinatura online gerenciada pelo Asaas. Alterar o plano manualmente aqui pode gerar divergência com a cobrança recorrente. Deseja continuar?',
        )
      ) {
        setLoading(false);
        return;
      }
      if (form.slug && isReservedSlug(form.slug)) {
        setError(RESERVED_SLUG_ERROR_MESSAGE);
        return;
      }
      const bp = form.billingProfile;
      const hasBillingData =
        Boolean(tenant.billingProfile) ||
        Boolean(
          bp &&
            Object.values(bp).some((v) => typeof v === 'string' && v.trim() !== ''),
        );

      const payload: UpdateTenantPayload = {
        ...form,
        email: form.email?.trim() || undefined,
        telefone: form.telefone?.trim() || undefined,
        billingProfile: hasBillingData
          ? {
              document: bp?.document?.trim() || undefined,
              legalName: bp?.legalName?.trim() || undefined,
              billingEmail: bp?.billingEmail?.trim() || undefined,
              phone: bp?.phone?.trim() || null,
              address: bp?.address?.trim() || null,
              legalRepresentativeName: bp?.legalRepresentativeName?.trim() || null,
              legalRepresentativeCpf: bp?.legalRepresentativeCpf?.trim() || null,
            }
          : undefined,
      };
      await updateTenant(tenant.id, payload);

      if (selectedLogo) {
        setLogoLoading(true);
        await uploadTenantLogo(tenant.id, selectedLogo);
      } else if (logoRemovalPending) {
        setLogoRemoving(true);
        await removeTenantLogo(tenant.id);
      }

      // Revalidação ISR sob demanda para refletir downgrade/upgrade ou troca de slug imediatamente
      await triggerRevalidate({ slug: tenant.slug });
      if (form.slug && form.slug !== tenant.slug) {
        await triggerRevalidate({ slug: form.slug });
      }

      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof HttpError ? err.message : 'Erro ao atualizar tenant.');
    } finally {
      setLogoLoading(false);
      setLogoRemoving(false);
      setLoading(false);
    }
  }

  return (
    <ModalShell
      isOpen
      title={`Editar — ${tenant.nome}`}
      onClose={onClose}
      size="lg"
      footer={
        <ModalFooter form="edit-tenant-form" onCancel={onClose} loading={loading} />
      }
    >
      <form id="edit-tenant-form" onSubmit={handleSubmit}>
        <div className="space-y-4 p-6">
          <ModalError message={error} />

          <div>
            <input
              ref={logoInputRef}
              type="file"
              accept={IMAGE_UPLOAD_ACCEPT}
              className="hidden"
              onChange={(event) => handleLogoSelected(event.target.files?.[0])}
            />
            <ImageUploadPanel
              title="Logo da igreja"
              description="Use a logo que será exibida nas telas e impressões do tenant."
              imageUrl={logoPreview}
              fallbackName={tenant.nome}
              alt={tenant.nome}
              uploading={logoLoading}
              removing={logoRemoving}
              removeDisabled={!logoPreview}
              onUploadClick={openLogoPicker}
              onRemoveClick={handleRemoveLogo}
            />
          </div>

          {logoError && (
            <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {logoError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Nome da Igreja"
              required
              value={form.nome}
              onChange={(e) => set('nome', e.target.value)}
            />
            <InputField
              label="Slug (URL)"
              required
              value={form.slug ?? ''}
              onChange={(e) =>
                set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
              }
              placeholder="igreja-exemplo"
              pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
              error={
                form.slug && isReservedSlug(form.slug) ? RESERVED_SLUG_ERROR_MESSAGE : null
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SelectField
              label="Plano"
              value={form.plano}
              onChange={(e) => handlePlanChange(e.target.value as Plano)}
            >
              <option value="GRATUITO">Gratuito (até 50 membros)</option>
              <option value="BASICO">Essencial (até 200 membros)</option>
              <option value="PROFISSIONAL">Profissional (ilimitado)</option>
            </SelectField>
            <InputField
              label="Limite de Membros Ativos"
              type="number"
              min={1}
              value={form.plano === 'PROFISSIONAL' ? '' : String(form.limiteMembros ?? '')}
              disabled={form.plano === 'PROFISSIONAL'}
              placeholder={form.plano === 'PROFISSIONAL' ? 'Ilimitado' : '50'}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                set('limiteMembros', Number.isNaN(parsed) ? undefined : parsed);
              }}
            />
            <SelectField
              label="Idioma padrão"
              value={form.idioma}
              onChange={(e) => set('idioma', e.target.value)}
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="pt-PT">Português (Portugal)</option>
              <option value="en-US">English (US)</option>
            </SelectField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="E-mail de contato"
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
            />
            <InputField
              label="Telefone"
              value={form.telefone}
              onChange={(e) => set('telefone', e.target.value)}
            />
          </div>

          <div className="border-t border-gray-100 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Dados Cadastrais e de Cobrança
              </h3>
              {tenant.billingProfile?.documentType && (
                <span className="inline-flex items-center rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                  {tenant.billingProfile.documentType}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Razão Social / Nome Completo"
                value={form.billingProfile?.legalName ?? ''}
                onChange={(e) => setBilling('legalName', e.target.value)}
                placeholder="Nome jurídico ou completo"
              />
              <InputField
                label="CPF ou CNPJ"
                value={form.billingProfile?.document ?? ''}
                onChange={(e) => setBilling('document', e.target.value)}
                placeholder="00.000.000/0000-00"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="E-mail de cobrança"
                type="email"
                value={form.billingProfile?.billingEmail ?? ''}
                onChange={(e) => setBilling('billingEmail', e.target.value)}
                placeholder="financeiro@igreja.com"
              />
              <InputField
                label="Telefone de cobrança"
                value={form.billingProfile?.phone ?? ''}
                onChange={(e) => setBilling('phone', e.target.value)}
                placeholder="(11) 99999-9999"
              />
            </div>
            <InputField
              label="Endereço"
              value={form.billingProfile?.address ?? ''}
              onChange={(e) => setBilling('address', e.target.value)}
              placeholder="Rua, número, bairro, cidade - UF"
            />
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Representante Legal"
                value={form.billingProfile?.legalRepresentativeName ?? ''}
                onChange={(e) => setBilling('legalRepresentativeName', e.target.value)}
                placeholder="Nome do responsável"
              />
              <InputField
                label="CPF do Representante Legal"
                value={form.billingProfile?.legalRepresentativeCpf ?? ''}
                onChange={(e) => setBilling('legalRepresentativeCpf', e.target.value)}
                placeholder="000.000.000-00"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => set('ativo', !form.ativo)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${form.ativo ? 'bg-indigo-600' : 'bg-gray-200'}`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${form.ativo ? 'translate-x-4' : 'translate-x-1'}`}
              />
            </button>
            <span className="text-sm text-gray-700">{form.ativo ? 'Ativo' : 'Inativo'}</span>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

// ─── Modal Novo Usuário ────────────────────────────────────────────────────────

function CreateUserModal({
  tenant,
  onClose,
  onSuccess,
}: {
  tenant: Tenant;
  onClose: () => void;
  onSuccess: (created: CreateTenantUserResponse) => void;
}) {
  const { createTenantUser } = useAdmin();
  const [form, setForm] = useState<CreateTenantUserPayload>({
    nome: '',
    email: '',
    role: 'ADMIN',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function set(key: keyof CreateTenantUserPayload, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const created = await createTenantUser(tenant.id, form);
      onSuccess(created);
      onClose();
    } catch (err) {
      setError(err instanceof HttpError ? err.message : 'Erro ao criar usuário.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ModalShell
      isOpen
      title={`Novo Usuário — ${tenant.nome}`}
      onClose={onClose}
      size="md"
      footer={
        <ModalFooter form="create-user-form" onCancel={onClose} loading={loading} />
      }
    >
      <form id="create-user-form" onSubmit={handleSubmit}>
        <div className="space-y-4 p-6">
          <ModalError message={error} />

          <InputField
            label="Nome"
            required
            value={form.nome}
            onChange={(e) => set('nome', e.target.value)}
            placeholder="João da Silva"
          />
          <InputField
            label="E-mail"
            type="email"
            required
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder="joao@igreja.com"
          />
          <SelectField
            label="Perfil"
            value={form.role}
            onChange={(e) => set('role', e.target.value)}
          >
            <option value="ADMIN">Administrador</option>
            <option value="STAFF">Colaborador</option>
            <option value="BASIC">Membro</option>
          </SelectField>
        </div>
      </form>
    </ModalShell>
  );
}

// ─── Painel de Configurações Comerciais ───────────────────────────────────────

function CommercialConfigPanel() {
  const { getPlatformConfig, updatePlatformConfig } = useAdmin();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [template, setTemplate] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    getPlatformConfig()
      .then((cfg: AdminPlatformConfig) => {
        if (!active) return;
        setWhatsapp(cfg.commercialWhatsapp ?? '');
        setEmail(cfg.commercialEmail ?? '');
        setTemplate(cfg.whatsappGreetingTemplate ?? '');
        setUpdatedAt(cfg.updatedAt ?? null);
      })
      .catch(() => {
        if (active) {
          setFeedback({
            type: 'error',
            message: 'Não foi possível carregar as configurações comerciais.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewUrl = buildCommercialWhatsappUrl({
    whatsapp: whatsapp || null,
    template,
    plano: 'PROFISSIONAL',
    ciclo: 'ANUAL',
    igreja: 'Igreja Esperança',
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const updated = await updatePlatformConfig({
        commercialWhatsapp: whatsapp.trim() || null,
        commercialEmail: email.trim() || null,
        whatsappGreetingTemplate: template.trim() || null,
      });
      setWhatsapp(updated.commercialWhatsapp ?? '');
      setEmail(updated.commercialEmail ?? '');
      setTemplate(updated.whatsappGreetingTemplate ?? '');
      setUpdatedAt(updated.updatedAt ?? null);

      await triggerRevalidate({ scope: 'platform-contact' });

      setFeedback({
        type: 'success',
        message:
          'Configurações comerciais salvas e cache da Landing Page revalidado com sucesso.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof HttpError
            ? err.message
            : 'Erro ao salvar configurações comerciais.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-sm text-gray-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Carregando configurações comerciais...
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-1 border-b border-gray-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">
            Contato Comercial da Plataforma One Elo
          </h2>
          <p className="text-sm text-gray-500">
            Controla os CTAs de contratação na Landing Page e no modal de upgrade do Dashboard.
          </p>
        </div>
        {updatedAt && (
          <span className="text-xs text-gray-400">
            Atualizado em {new Date(updatedAt).toLocaleString('pt-BR')}
          </span>
        )}
      </div>

      <form onSubmit={handleSave} className="mt-6 space-y-5 max-w-2xl">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <InputField
              label="WhatsApp Comercial (E.164)"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+5511999999999"
            />
            <p className="mt-1 text-xs text-gray-500">
              Se deixado em branco, o botão abre o formulário fallback de Lead automaticamente.
            </p>
          </div>
          <div>
            <InputField
              label="E-mail Comercial"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="comercial@oneelo.com.br"
            />
          </div>
        </div>

        <div>
          <TextareaField
            label="Mensagem Pré-preenchida do WhatsApp"
            rows={3}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            placeholder="Olá! Tenho interesse no plano {plano} da One Elo para a igreja {igreja}."
          />
          <p className="mt-1 text-xs text-gray-500">
            Variáveis aceitas: <code className="rounded bg-gray-100 px-1">{'{plano}'}</code>,{' '}
            <code className="rounded bg-gray-100 px-1">{'{ciclo}'}</code> e{' '}
            <code className="rounded bg-gray-100 px-1">{'{igreja}'}</code>.
          </p>
        </div>

        {previewUrl ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
            <p className="font-semibold flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              Preview ativo (WhatsApp Comercial)
            </p>
            <p className="mt-1 break-all font-mono text-[11px] text-emerald-800">
              {previewUrl}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
            WhatsApp em branco: a Landing Page e o <code>&lt;PlanUpgradeGate /&gt;</code> exibirão o formulário de captura de Leads diretamente.
          </div>
        )}

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar Configurações
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Painel de Leads Comerciais ───────────────────────────────────────────────

function CommercialLeadsPanel({
  onSummaryChange,
}: {
  onSummaryChange?: (novoCount: number) => void;
}) {
  const { listLeads, updateLeadStatus } = useAdmin();
  const [data, setData] = useState<AdminLeadsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | ''>('');
  const [origemFilter, setOrigemFilter] = useState<LeadOrigin | ''>('');
  const [planoFilter, setPlanoFilter] = useState<Plano | ''>('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    listLeads({
      status: statusFilter,
      origem: origemFilter,
      planoInteresse: planoFilter,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setError('');
        onSummaryChange?.(res.summary.novo);
      })
      .catch(() => {
        if (active) setError('Erro ao carregar leads comerciais.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, origemFilter, planoFilter, reloadTick]);

  async function handleStatusChange(id: string, nextStatus: LeadStatus) {
    setUpdatingId(id);
    try {
      await updateLeadStatus(id, nextStatus);
      triggerReload();
    } catch (err) {
      setError(
        err instanceof HttpError ? err.message : 'Erro ao atualizar status do lead.',
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Total de Leads</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {data?.summary.total ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <p className="text-xs font-medium text-amber-700">Novos</p>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {data?.summary.novo ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <p className="text-xs font-medium text-blue-700">Contatados</p>
          <p className="mt-1 text-2xl font-bold text-blue-900">
            {data?.summary.contatado ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-xs font-medium text-emerald-700">Convertidos</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">
            {data?.summary.convertido ?? 0}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div className="w-44">
          <SelectField
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as LeadStatus | '')}
          >
            <option value="">Todos</option>
            <option value="NOVO">Novo</option>
            <option value="CONTATADO">Contatado</option>
            <option value="CONVERTIDO">Convertido</option>
          </SelectField>
        </div>
        <div className="w-48">
          <SelectField
            label="Origem"
            value={origemFilter}
            onChange={(e) => setOrigemFilter(e.target.value as LeadOrigin | '')}
          >
            <option value="">Todas</option>
            <option value="LANDING">Landing Page</option>
            <option value="UPGRADE_DASHBOARD">Upgrade Dashboard</option>
          </SelectField>
        </div>
        <div className="w-44">
          <SelectField
            label="Plano"
            value={planoFilter}
            onChange={(e) => setPlanoFilter(e.target.value as Plano | '')}
          >
            <option value="">Todos</option>
            <option value="BASICO">Essencial</option>
            <option value="PROFISSIONAL">Profissional</option>
            <option value="GRATUITO">Gratuito</option>
          </SelectField>
        </div>
        <button
          type="button"
          onClick={triggerReload}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white py-12 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Carregando leads...
        </div>
      ) : !data?.items.length ? (
        <div className="rounded-2xl border border-gray-200 bg-white py-12 text-center text-sm text-gray-500">
          Nenhum lead encontrado com os filtros selecionados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-2xs">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Contato / Igreja</th>
                <th className="px-4 py-3">Plano / Origem</th>
                <th className="px-4 py-3">Mensagem</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.items.map((lead) => (
                <tr key={lead.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3 align-top">
                    <p className="font-semibold text-gray-900">{lead.nome}</p>
                    {lead.nomeIgreja && (
                      <p className="text-xs font-medium text-indigo-700">
                        {lead.nomeIgreja}
                      </p>
                    )}
                    <p className="text-xs text-gray-500">{lead.email}</p>
                    {lead.telefone && (
                      <p className="text-xs font-mono text-gray-500">{lead.telefone}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-col items-start gap-1">
                      {lead.planoInteresse ? (
                        <Badge
                          label={`${getPlanLabel(lead.planoInteresse)}${lead.ciclo ? ` (${lead.ciclo === 'ANUAL' ? 'Anual' : 'Mensal'})` : ''}`}
                          color={PLANO_COLORS[lead.planoInteresse]}
                        />
                      ) : (
                        <span className="text-xs text-gray-400">Geral</span>
                      )}
                      <Badge
                        label={LEAD_ORIGIN_LABELS[lead.origem]}
                        color={
                          lead.origem === 'UPGRADE_DASHBOARD'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-sky-50 text-sky-700'
                        }
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top max-w-xs">
                    <p className="text-xs text-gray-600 whitespace-pre-wrap">
                      {lead.mensagem || '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top text-xs text-gray-500 whitespace-nowrap">
                    {new Date(lead.createdAt).toLocaleString('pt-BR')}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex items-center gap-2">
                      <select
                        value={lead.status}
                        disabled={updatingId === lead.id}
                        onChange={(e) =>
                          handleStatusChange(lead.id, e.target.value as LeadStatus)
                        }
                        className={`rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold focus:border-indigo-500 focus:outline-none ${LEAD_STATUS_COLORS[lead.status]}`}
                      >
                        <option value="NOVO">{LEAD_STATUS_LABELS.NOVO}</option>
                        <option value="CONTATADO">{LEAD_STATUS_LABELS.CONTATADO}</option>
                        <option value="CONVERTIDO">{LEAD_STATUS_LABELS.CONVERTIDO}</option>
                      </select>
                      {updatingId === lead.id && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Página Principal ──────────────────────────────────────────────────────────

type AdminTab = 'tenants' | 'leads' | 'commercial';

export default function AdminTenantsPage() {
  const { listTenants, listLeads } = useAdmin();
  const [activeTab, setActiveTab] = useState<AdminTab>('tenants');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newLeadsCount, setNewLeadsCount] = useState(0);

  const [originFilter, setOriginFilter] = useState<TenantOrigin | ''>('');
  const [planFilter, setPlanFilter] = useState<Plano | ''>('');
  const [searchTerm, setSearchTerm] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [editTarget, setEditTarget] = useState<Tenant | null>(null);
  const [userTarget, setUserTarget] = useState<Tenant | null>(null);
  const [createdUserActivation, setCreatedUserActivation] = useState<{
    tenantName: string;
    user: CreateTenantUserResponse;
  } | null>(null);

  const filteredTenants = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return tenants.filter((t) => {
      if (originFilter && (t.origemCadastro ?? 'SUPER_ADMIN') !== originFilter) {
        return false;
      }
      if (planFilter && t.plano !== planFilter) {
        return false;
      }
      if (
        query &&
        !t.nome.toLowerCase().includes(query) &&
        !t.slug.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [tenants, originFilter, planFilter, searchTerm]);

  const tenantColumns: Column<Tenant>[] = [
    {
      key: 'nome',
      header: 'Igreja',
      render: (t) => (
        <div>
          <p className="font-medium text-gray-900">{t.nome}</p>
          <p className="text-xs text-gray-400 font-mono mt-0.5">{t.slug}</p>
        </div>
      ),
    },
    {
      key: 'origem',
      header: 'Origem',
      render: (t) => {
        const origem = t.origemCadastro ?? 'SUPER_ADMIN';
        return (
          <div>
            <Badge label={ORIGIN_LABELS[origem]} color={ORIGIN_COLORS[origem]} />
            {t.termsAcceptedAt && (
              <p className="text-[11px] text-gray-400 mt-0.5">
                Termos {new Date(t.termsAcceptedAt).toLocaleDateString('pt-BR')}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'plano',
      header: 'Plano',
      render: (t) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge label={PLAN_LABELS[t.plano]} color={PLANO_COLORS[t.plano]} />
            {t.billingManaged && (
              <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 ring-1 ring-indigo-200">
                Cobrança online
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {t.plano === 'PROFISSIONAL'
              ? 'Ilimitado'
              : `Até ${t.limiteMembros ?? (t.plano === 'BASICO' ? 200 : 50)} membros`}
          </p>
        </div>
      ),
    },
    {
      key: 'ativo',
      header: 'Status',
      render: (t) => (
        <Badge
          label={t.ativo ? 'Ativo' : 'Inativo'}
          color={t.ativo ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}
        />
      ),
    },
    {
      key: 'users',
      header: 'Usuários',
      render: (t) => t._count?.users ?? 0,
    },
    {
      key: 'createdAt',
      header: 'Criado em',
      render: (t) => (
        <span className="text-xs">{new Date(t.createdAt).toLocaleDateString('pt-BR')}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (t) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => setUserTarget(t)}
            className="px-2.5 py-1.5 text-xs text-indigo-600 hover:bg-indigo-50 rounded-lg transition font-medium"
          >
            + Usuário
          </button>
          <Link
            href={`/admin/logs?tenantId=${t.id}`}
            className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition font-medium"
          >
            Ver logs
          </Link>
          <button
            onClick={() => setEditTarget(t)}
            className="px-2.5 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded-lg transition font-medium"
          >
            Editar
          </button>
        </div>
      ),
    },
  ];

  async function fetchTenants() {
    setLoading(true);
    setError('');
    try {
      const data = await listTenants();
      setTenants(data);
    } catch {
      setError('Erro ao carregar tenants.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    listTenants()
      .then((data) => {
        setTenants(data);
      })
      .catch(() => {
        setError('Erro ao carregar tenants.');
      })
      .finally(() => {
        setLoading(false);
      });

    listLeads()
      .then((res) => setNewLeadsCount(res.summary.novo))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      {/* Navegação de abas do Super Admin */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('tenants')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'tenants'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Igrejas ({tenants.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('leads')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'leads'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Leads Comerciais
            {newLeadsCount > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  activeTab === 'leads'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {newLeadsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('commercial')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'commercial'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Settings className="h-4 w-4" />
            Configurações Comerciais
          </button>
        </div>

        {activeTab === 'tenants' && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition shadow-sm"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4.5v15m7.5-7.5h-15"
              />
            </svg>
            Novo Tenant
          </button>
        )}
      </div>

      {activeTab === 'tenants' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
            <div className="min-w-[200px] flex-1">
              <InputField
                label="Buscar igreja ou slug"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Ex: ccrv, esperança..."
              />
            </div>
            <div className="w-44">
              <SelectField
                label="Origem"
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as TenantOrigin | '')}
              >
                <option value="">Todas as origens</option>
                <option value="SELF_SERVICE">Self-Service</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </SelectField>
            </div>
            <div className="w-44">
              <SelectField
                label="Plano"
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value as Plano | '')}
              >
                <option value="">Todos os planos</option>
                <option value="GRATUITO">Gratuito</option>
                <option value="BASICO">Essencial</option>
                <option value="PROFISSIONAL">Profissional</option>
              </SelectField>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
              {error}
            </div>
          )}

          <DataTable
            columns={tenantColumns}
            data={filteredTenants}
            loading={loading}
            emptyTitle="Nenhum tenant encontrado"
            emptyDescription="Ajuste os filtros ou clique em 'Novo Tenant' para cadastrar uma igreja."
          />
        </div>
      )}

      {activeTab === 'leads' && (
        <CommercialLeadsPanel onSummaryChange={setNewLeadsCount} />
      )}

      {activeTab === 'commercial' && <CommercialConfigPanel />}

      {showCreate && (
        <CreateTenantModal
          onClose={() => setShowCreate(false)}
          onSuccess={fetchTenants}
        />
      )}
      {editTarget && (
        <EditTenantModal
          tenant={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={fetchTenants}
        />
      )}
      {userTarget && (
        <CreateUserModal
          tenant={userTarget}
          onClose={() => setUserTarget(null)}
          onSuccess={(created) => {
            const tenantName = userTarget.nome;
            fetchTenants();
            setCreatedUserActivation({ tenantName, user: created });
          }}
        />
      )}
      {createdUserActivation && (
        <WelcomeActivationModal
          isOpen
          onClose={() => setCreatedUserActivation(null)}
          title="Usuário Criado com Sucesso!"
          badgeTitle={`${createdUserActivation.user.nome} foi cadastrado(a) como pendente!`}
          description="Envie o link abaixo para que o usuário defina sua senha ou entre com Google."
          membro={{
            nome: createdUserActivation.user.nome,
            email: createdUserActivation.user.email,
          }}
          user={createdUserActivation.user}
          activationLink={createdUserActivation.user.activationLink}
          tenantName={createdUserActivation.tenantName}
        />
      )}
    </div>
  );
}
