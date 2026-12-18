'use client';

import { api } from '@/lib/api';
import { buildImageFormData } from '@/lib/image-upload';
import type {
  AdminLeadsResponse,
  AdminPlatformConfig,
  LeadItem,
  LeadOrigin,
  LeadStatus,
  Plano,
  Role,
  Tenant,
} from '@/types';

export interface CreateTenantPayload {
  nome: string;
  slug: string;
  plano?: Plano;
  limiteMembros?: number;
  email?: string;
  telefone?: string;
  idioma?: string;
  adminNome: string;
  adminEmail: string;
  adminSenha: string;
}

export interface UpdateTenantBillingProfilePayload {
  document?: string;
  legalName?: string;
  billingEmail?: string;
  phone?: string | null;
  address?: string | null;
  legalRepresentativeName?: string | null;
  legalRepresentativeCpf?: string | null;
}

export interface UpdateTenantPayload {
  nome?: string;
  slug?: string;
  plano?: Plano;
  limiteMembros?: number;
  ativo?: boolean;
  email?: string;
  telefone?: string;
  idioma?: string;
  billingProfile?: UpdateTenantBillingProfilePayload;
}

export interface CreateTenantUserPayload {
  nome: string;
  email: string;
  role?: Role;
}

export interface CreateTenantUserResponse {
  id: string;
  nome: string;
  email: string;
  role: Role;
  status: string;
  activationExpiresAt?: string | null;
  createdAt: string;
  activationLink: string;
}

export interface UpdatePlatformConfigPayload {
  commercialWhatsapp?: string | null;
  commercialEmail?: string | null;
  whatsappGreetingTemplate?: string | null;
}

export interface AdminAuditLogItem {
  id: string;
  tenantId: string | null;
  tenantName: string | null;
  tenantSlug: string | null;
  userId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  entidade: string;
  entidadeId: string;
  acao: string;
  category: string;
  description: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminAuditLogsResponse {
  items: AdminAuditLogItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListAdminLogsFilters {
  tenantId?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export function useAdmin() {
  async function listTenants(): Promise<Tenant[]> {
    return api.get('/api/admin/tenants');
  }

  async function createTenant(data: CreateTenantPayload): Promise<{ tenant: Tenant }> {
    return api.post('/api/admin/tenants', data);
  }

  async function updateTenant(id: string, data: UpdateTenantPayload): Promise<Tenant> {
    return api.patch(`/api/admin/tenants/${id}`, data);
  }

  async function uploadTenantLogo(id: string, file: File): Promise<Tenant> {
    return api.post(`/api/admin/tenants/${id}/logo`, buildImageFormData(file));
  }

  async function removeTenantLogo(id: string): Promise<Tenant> {
    return api.delete(`/api/admin/tenants/${id}/logo`);
  }

  async function createTenantUser(
    tenantId: string,
    data: CreateTenantUserPayload,
  ): Promise<CreateTenantUserResponse> {
    return api.post(`/api/admin/tenants/${tenantId}/usuarios`, data);
  }

  async function getPlatformConfig(): Promise<AdminPlatformConfig> {
    return api.get('/api/admin/platform-config');
  }

  async function updatePlatformConfig(
    data: UpdatePlatformConfigPayload,
  ): Promise<AdminPlatformConfig> {
    return api.put('/api/admin/platform-config', data);
  }

  async function listLeads(filters?: {
    status?: LeadStatus | '';
    origem?: LeadOrigin | '';
    planoInteresse?: Plano | '';
  }): Promise<AdminLeadsResponse> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.origem) params.set('origem', filters.origem);
    if (filters?.planoInteresse) params.set('planoInteresse', filters.planoInteresse);
    const qs = params.toString();
    return api.get(`/api/admin/leads${qs ? `?${qs}` : ''}`);
  }

  async function updateLeadStatus(id: string, status: LeadStatus): Promise<LeadItem> {
    return api.patch(`/api/admin/leads/${id}`, { status });
  }

  async function listLogs(
    filters: ListAdminLogsFilters = {},
  ): Promise<AdminAuditLogsResponse> {
    const params = new URLSearchParams();
    if (filters.tenantId) params.set('tenantId', filters.tenantId);
    if (filters.category) params.set('category', filters.category);
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    if (filters.search) params.set('search', filters.search);
    if (filters.page) params.set('page', String(filters.page));
    if (filters.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return api.get(`/api/admin/logs${qs ? `?${qs}` : ''}`);
  }

  return {
    listTenants,
    createTenant,
    updateTenant,
    uploadTenantLogo,
    removeTenantLogo,
    createTenantUser,
    getPlatformConfig,
    updatePlatformConfig,
    listLeads,
    updateLeadStatus,
    listLogs,
  };
}
